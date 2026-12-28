"use strict";

// The slides fitted, checked and drawn: PNG, JPEG, PDF and sheets (design 4.4 to 4.7 and
// 7). look.js, slides.js and fit.js say what a slide looks like, page.js asks the finished
// one what came out; here is the order of it, and what is said about it.
//
// Two kinds of trouble are kept apart. What the person can put right, words that do not
// fit and letters no font has, is given back as faults of all slides together. What only
// this kit or a font can be blamed for is an Error that names the slide.

const { fault, note, refusal } = require("./faults");
const { isDark } = require("./color");
const { UNITS } = require("./figure");
const { cut } = require("./params");
const { altOf } = require("./report");
const { wordsOf } = require("./outline");
const { wantsJpeg } = require("./places");
const { SHAPES } = require("./call");
const { PROBES, documentOf, filesOf, unquoted } = require("./page");
const { linesOn, withoutOrigin } = require("./pdf");
const { withoutFontWords } = require("./fontnames");
const { GENERAL } = require("./stand");
const { signsApart, standOn } = require("./accents");
const { count, cjkLanguage, grouped, list, shown } = require("./text");
const { measure } = require("./picturefile");

const kitLook = () => ({ ...require("./look"), ...require("./slides"), ...require("./fit") });

// What a slide keeps free of words: the least height of the first line's capitals from the
// top, the least from the last line to the foot, and at 9:16 what TikTok lays over it. A
// few pixels less than the look leaves, as the ink of a letter can stand over its line.
const FREE = { top: 120, foot: 30 };
const COVERED = { top: 154, foot: 422, right: 173 };

const JPEG = 92; //        the quality of a slide as JPEG, in its folder and in a PDF of pictures
const PRINT = 300_000; //  ms: 35 slides with a photo each took 28 s on a busy computer
const PDF_MOST = 256 * 1048576; // the largest that was seen but for drawings of dashes had 173 MB

const twoDigits = (number) => String(number).padStart(2, "0");
const slidesOf = (numbers) => `${numbers.length === 1 ? "slide" : "slides"} ${list([...new Set(numbers)].map(String))}`;
const capital = (words) => words[0].toUpperCase() + words.slice(1);
const nameOf = (name) => shown(cut(name, 60));

// ─── what every slide is drawn with ───────────────────────────────────────

const picturesOf = (slide) => [slide.picture, ...slide.halves.map((half) => half.picture)].filter(Boolean);
const textsOf = (slides) => slides.flatMap((slide) => wordsOf(slide).map((part) => part.text));

// The language Chrome breaks the lines by: the one the outline has, else, where most of
// the letters are Chinese, Japanese or Korean ones, theirs, as their lines have no spaces to
// break at. The page itself still says none, as nobody said which it is.
function brokenBy(slides, lang) {
  if (lang) return lang;
  const texts = textsOf(slides);
  const letters = texts.join("").match(/\p{L}/gu) || [];
  const theirs = letters.filter((letter) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(letter));
  return theirs.length * 2 > letters.length ? cjkLanguage(texts) : "";
}

// The fonts of commands: one of the brand's own faces that is made for it, if it has one, and
// the computer's.
function monoOf(faces) {
  const own = faces.find(({ family }) => /mono|code/i.test(family));
  return {
    own: own ? `"${own.family.replace(/["\\]/g, "\\$&")}"` : null,
    computers: process.platform === "darwin" ? "ui-monospace, monospace" : "monospace",
  };
}

// Every word the slides draw, for the fonts behind the brand's own: also the sign and the
// brand's name, which can be in another script than the outline. The name never stands beside a
// sign (slides.js).
function wordsDrawn(job, lang) {
  const runs = job.outline.slides.flatMap((slide) => wordsOf(slide).flatMap((part) => part.runs));
  const { sign } = job.set;
  return {
    texts: [...textsOf(job.outline.slides), ...(sign ? [sign] : [])], commands: runs.filter((run) => run.command).map((run) => run.text),
    name: (!sign && job.brand.name) || "", lang,
  };
}

// All that the slides of a run share: the brand as the look takes it, the files that lie
// beside a page by the names it has for them, and which file of source/ each of them is.
async function settingOf(browser, job, look) {
  const { slides } = job.outline;
  const faces = job.brand.fonts.faces;
  const lang = brokenBy(slides, job.set.lang);
  const files = filesOf(faces);
  const from = new Map();
  const beside = (src, one) => {
    files[src] = { bytes: one.bytes, mime: one.mime };
    from.set(src, one);
    return { ...one, src };
  };
  const ending = (file) => file.slice(file.lastIndexOf("."));
  const pictures = new Map([...job.pictures].map(([name, one], at) => [name, one && beside(`picture-${at + 1}${ending(one.file)}`, one)]));
  const logo = job.logo && { ...job.logo, files: job.logo.files.map((one, at) => beside(`logo-${at + 1}${ending(one.file)}`, one)) };
  const behind = await standOn(browser, { ...wordsDrawn(job, lang), fonts: job.brand.fonts, mono: monoOf(faces) });
  const brand = look.turned({ ...job.brand, logo, stand: behind.stand, titled: behind.titled, named: behind.named, mono: behind.mono });
  return {
    look: { ...look, css: `${look.css}\n${behind.css}` }, brand, pictures, files, from, faces, lang: job.set.lang,
    set: { ...job.set, lang, card: slides.length === 1 },
    before: behind.before, amiss: behind.amiss,
    title: job.outline.name || job.brand.name || "Carousel",
  };
}

const alone = ({ look, faces, title, lang }, html) => documentOf([html], { css: look.css, faces, title, lang });

// ─── the letters ──────────────────────────────────────────────────────────

// Which font Chrome drew each of these letters with, as { name, box }: `box` where no font
// has it, which Chrome tells by the name of the first font of the list alone, in the face of
// the words. So a code point that is no letter at all is asked with them.
async function drawnWith(page, font, letters) {
  const got = await fontsOf(page, font, letters);
  const [none] = got.pop();
  return got.map((fonts) => ({
    name: (fonts.find((one) => !isSame(one, none)) || fonts[0] || { familyName: "" }).familyName,
    box: fonts.every((one) => isSame(one, none)),
  }));
}

// A mark behind a space, which is one letter with it, holds no letter of a script, and for some
// Chrome then finds no font. Among the words of its line it can find one, by a letter there. So
// each line of the slide that has such a mark is asked with it and without it: the name of the
// font that draws it, or null where it is a box in one of them, as in a line of digits.
async function drawnInWords(page, font, letter) {
  const lines = await page.evaluate(`linesWith(${JSON.stringify(letter)})`);
  const got = await fontsOf(page, font, lines.flatMap((line) => [line.replaceAll(letter, " "), line]));
  const [none] = got.pop();
  const glyphs = (fonts, wanted) => fonts.filter((one) => isSame(one, wanted)).reduce((sum, one) => sum + one.glyphCount, 0);
  let name = null;
  for (let at = 0; at < got.length; at += 2) {
    const [without, both] = [got[at], got[at + 1]];
    if (glyphs(both, none) > glyphs(without, none)) return null;
    name ||= both.find((one) => glyphs(both, one) > glyphs(without, one))?.familyName;
  }
  return name || null;
}

const isSame = (one, other) => ["familyName", "postScriptName", "isCustomFont"].every((key) => one[key] === other[key]);

// The fonts Chrome draws each of these letters with, and at the end a code point that is none.
async function fontsOf(page, font, letters) {
  await page.evaluate(`layLetters(${JSON.stringify(font)}, ${JSON.stringify(letters)})`);
  await page.call("DOM.enable");
  await page.call("CSS.enable");
  const { root } = await page.call("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await page.call("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "#easycarouselkit-letters > span" });
  const got = [];
  for (const nodeId of nodeIds) {
    const { fonts } = await page.call("CSS.getPlatformFontsForNode", { nodeId });
    got.push(fonts);
  }
  await page.evaluate("dropLetters()");
  return got;
}

// A file of the font folder that begins as a font does and that Chrome cannot read ends the
// run, as the words would else be drawn, and measured, in another font.
async function refuseBroken(page, faces) {
  const broken = await page.evaluate(`facesBroken(${faces.length})`);
  if (!broken.length) return;
  const files = [...new Set(broken.map((at) => faces[at].file.slice(faces[at].file.lastIndexOf("/") + 1)))];
  const one = files.length === 1;
  throw refusal(
    `Chrome cannot read the font ${one ? "file" : "files"} ${sixOf(files.map(nameOf), "and")}: ` +
      `${one ? "it is" : "they are"} cut off or damaged. Make the font folder again with easyfontkit`,
  );
}

// What the slides' letters are drawn with where that is not the font they ask for. Each
// letter of a font is asked once in a run, on the first slide that has it.
//
//   missing(page)   the letters of this slide no font has; it keeps the others by itself
//   gone            the families asked for that are not on this computer, with what drew
//                   their letters
//   others          Map from "family, font that drew them" to those letters
//
// `before` holds the families that go before the computer's first font (accents.js): nobody
// asked for those by name, so nothing is said of the letters they lack.
function letterBook({ faces, before }) {
  const isComputers = (family) => GENERAL.test(family) || Object.values(before).includes(family);
  const own = new Set(faces.map(({ family }) => family.toLowerCase()));
  const known = new Map();
  const book = { gone: new Map(), others: new Map(), missing };

  async function missing(page) {
    const boxes = new Set();
    const asked = JSON.stringify(PROBES.map(([family]) => family));
    for (const { bare, families, there, from } of await page.evaluate(`lettersLacking(${asked})`)) {
      const font = `${bare}${families.join(", ")}`;
      const [first] = families.map(unquoted);
      const away = !there && !isComputers(first) && !own.has(first.toLowerCase());
      for (const { family, letters } of from) {
        // One letter of a family that is in the list tells which font that is; of those that
        // no family of it has each is asked, as Chrome looks for a font for each.
        const asked = (family === null ? letters : letters.slice(0, 1)).filter((letter) => !known.has(`${font} ${letter}`));
        const told = asked.length ? await drawnWith(page, font, asked) : [];
        asked.forEach((letter, at) => known.set(`${font} ${letter}`, family === null ? told[at] : { ...told[at], box: false }));
        for (const letter of letters) {
          let { name, box } = known.get(`${font} ${family === null ? letter : letters[0]}`) || known.get(`${font} ${letter}`);
          if (!known.has(`${font} ${letter}`)) known.set(`${font} ${letter}`, { name, box });
          // Told for this slide alone, as it hangs on the words around the mark.
          const inWords = box && letter.startsWith(" ") ? await drawnInWords(page, font, letter) : null;
          if (inWords) [name, box] = [inWords, false];
          if (box) boxes.add(letter);
          else if (away) book.gone.set(first, book.gone.get(first) || name);
          // An emoji comes from the font of emojis on every computer, and nobody means another.
          else if (!isComputers(first) && !/emoji/i.test(name)) keep(`${first}\n${name}`, letter);
        }
      }
    }
    return [...boxes];
  }
  function keep(key, letter) {
    if (!book.others.has(key)) book.others.set(key, new Set());
    book.others.get(key).add(letter);
  }
  return book;
}

// A letter as a message shows it, with its number where a reader may see only a box.
const codeOf = (sign) => `U+${sign.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
const numbered = (letter) => `${shown(letter)} (${[...letter].map(codeOf).join(" ")})`;

// One fault a slide, with the line the first of the letters stands in.
function lettersFault(slide, letters) {
  const part = [...wordsOf(slide)].find(({ text }) => letters.some((letter) => text.includes(letter)));
  const one = letters.length === 1;
  const some = letters.slice(0, 8).map(numbered);
  const said = letters.length > 8 ? `${some.join(", ")} and ${letters.length - 8} more` : list(some);
  const it = one ? "it" : "them";
  const words =
    `no font here has the ${one ? "letter" : "letters"} ${said}; ` +
    `write ${it} another way, or give a font that has ${it} as fonts`;
  return fault(words, { slide: slide.number, line: part ? part.line : slide.line, kind: slide.kind });
}

// ─── words that do not fit ────────────────────────────────────────────────

// The line of the outline that words begin in from which on they are too many: the part
// that holds the most of them, of those the fit names if one does.
const ROLES = { item: "items", line: "lines", figure: "large", head: "halves" };

function lineOf(slide, { from, part }) {
  const wanted = from.split(" ").filter(Boolean);
  const role = ROLES[part] || part;
  const all = wordsOf(slide);
  const own = [slide[role]].flat().filter(Boolean).map((one) => one.head || one);
  for (let many = wanted.length; many > 0; many--) {
    const words = wanted.slice(0, many).join(" ");
    const found = [...all.filter((one) => own.includes(one)), ...all].find(({ text }) => text.replace(/\s+/g, " ").includes(words));
    if (found) return found.line;
  }
  return slide.line;
}

const tall = SHAPES.get("4:5");

async function fits(browser, setting, slide, set) {
  const { html } = setting.look.slide(slide, setting.brand, set, (name) => setting.pictures.get(name) || null);
  const page = await browser.openPage(alone(setting, html), { width: set.width, height: set.height, files: setting.files });
  try {
    await page.evaluate("fontsAsked().then(() => true)");
    return !(await layOut(page, setting.look)).fault;
  } finally {
    await page.close();
  }
}

const NO_SIZE = "its words do not fit, however small they are drawn; take some out, or give them a slide of their own";

// The words of a slide that do not fit, and at another shape than 4:5, which has the most
// room for them, whether they do there.
async function fitFault(browser, setting, slide, told) {
  const words = told.from ? setting.look.tooMany(told) : NO_SIZE;
  const other = setting.set.shape !== "4:5" && (await fits(browser, setting, slide, { ...setting.set, shape: "4:5", ...tall }));
  const there = told.wide ? "; at 4:5 it fits" : "; at 4:5 they fit";
  return fault(`${words}${other ? there : ""}`, { slide: slide.number, line: lineOf(slide, told), kind: slide.kind });
}

// ─── one slide ────────────────────────────────────────────────────────────

const layOut = (page, { lay, SCALE }) => page.evaluate(`(${lay})(${JSON.stringify(SCALE)}, ${JSON.stringify(UNITS)})`);

// What the finished slide is asked, from the outline: its texts, a quote's lines being one,
// the numbers of its items, the sign and the name.
function askedOf(slide, { set, brand }) {
  const quoted = new Set(slide.quote);
  const plain = (part) => ({ text: part.text, runs: part.runs.map((run) => run.text) });
  const parts = wordsOf(slide);
  const texts = parts.filter((part) => !quoted.has(part)).map(plain);
  if (slide.quote.length) {
    const text = slide.quote.map((part) => part.text).join("\n");
    texts.push({ text, runs: slide.quote.flatMap((part) => plain(part).runs) });
  }
  const items = [...slide.items, ...slide.halves.flatMap((half) => half.items)];
  const numbers = items.filter((item) => item.numeral !== null).map((item) => item.numeral);
  const covered = set.shape === "9:16";
  return {
    texts, numbers, sign: set.sign || "", name: brand.name || "", lang: set.lang, width: set.width, height: set.height,
    free: {
      top: covered ? COVERED.top : FREE.top,
      bottom: set.height - (covered ? COVERED.foot : 0) - FREE.foot,
      right: set.width - (covered ? COVERED.right : 0),
    },
  };
}

// A picture of the page as it stands, a slide of `width` by `height` at its corner.
async function shoot(page, { width, height }, { format = "png", quality, scale = 1 } = {}) {
  const clip = { x: 0, y: 0, width, height, scale };
  const { data } = await page.call("Page.captureScreenshot", { format, ...(quality ? { quality } : {}), clip });
  return Buffer.from(data, "base64");
}

// A PNG that is whole and has the size of its slide.
function checkedPng(bytes, { width, height }, number) {
  const sides = measure(bytes, "png");
  if (sides && sides.width === width && sides.height === height && bytes.subarray(-8, -4).toString("latin1") === "IEND") return bytes;
  throw new Error(`Chrome gave no whole picture of slide ${number}: run again`);
}

function blamed({ number, kind }, wrong) {
  const more = wrong.length > 3 ? `; and ${wrong.length - 3} more` : "";
  return `slide ${number} (${kind}) did not come out right: ${wrong.slice(0, 3).join("; ")}${more}`;
}

// Lays one slide out alone on a page of its own size, asks its letters, fits its words,
// asks the finished slide what may not be, and takes its picture. `asks` is false where a
// picture is missing, and then only the faults are looked for; `draws` is false where the
// run ends anyway, and then no picture is taken.
async function drawOne(browser, setting, job, slide, book, { asks, draws }) {
  const { look, brand, set } = setting;
  const { html, notes, onLight, fields } = look.slide(slide, brand, set, (name) => setting.pictures.get(name) || null);
  const page = await browser.openPage(alone(setting, html), { width: set.width, height: set.height, files: setting.files });
  try {
    const faults = [];
    await refuseBroken(page, setting.faces);
    let missing = await book.missing(page);
    // The name beside a sign goes where no font has its letters, as the sign is there without it too.
    if (missing.length && (await page.evaluate("dropNames()"))) missing = await book.missing(page);
    if (missing.length) faults.push(lettersFault(slide, missing));
    const got = await layOut(page, look);
    if (got.fault) faults.push(await fitFault(browser, setting, slide, got.fault));
    if (faults.length || !asks) return { faults };

    const srcs = picturesOf(slide).map(({ name }) => setting.pictures.get(name).src);
    await page.evaluate("settled()");
    const seen = await page.evaluate(`inspect(${JSON.stringify({ ...askedOf(slide, setting), srcs })})`);
    if (seen.wrong.length) return { faults, wrong: blamed(slide, seen.wrong) };

    if (!draws) return { faults };

    const name = twoDigits(slide.number);
    const png = job.run.write(`${name}.png`, checkedPng(await shoot(page, set), set, slide.number));
    // Where a place asks for one, or takes no PNG as large as this one.
    const jpeg = wantsJpeg(job.set.for, png.bytes, job.outline.slides.length) && (await shoot(page, set, { format: "jpeg", quality: JPEG }));
    const jpg = jpeg ? job.run.write(`jpg/${name}.jpg`, jpeg) : null;
    const lines = seen.parts.flatMap((part) => part.lines);
    const alts = JSON.stringify(picturesOf(slide).map(({ alt }) => alt));
    const section = await page.evaluate(`finished(${alts}, ${JSON.stringify(brand.name || "Logo")})`);
    // Last, as the page holds no slide after it.
    const apart = await signsApart(page, [...new Set([...setting.amiss.words.apart, ...setting.amiss.name.apart])]);
    return { faults, png, jpg, notes, onLight, fields, got, seen, lines, section, apart };
  } finally {
    await page.close();
  }
}

// The lines of the slide's own words, without its sign, its brand's name and its numbers.
function ownLines(parts) {
  const own = parts.filter(({ part }) => !["sign", "name", "number"].includes(part));
  return own.flatMap((part) => part.lines).map(({ text, size }) => ({ text, size }));
}

// ─── all of them ──────────────────────────────────────────────────────────

// Every slide as a PNG, and as a JPEG where a place needs one (contract 12). `finished`
// is what the PDF is made of: each slide's HTML as it ended, with its lines.
async function drawSlides(browser, job, { look = kitLook() } = {}) {
  const setting = await settingOf(browser, job, look);
  const book = letterBook(setting);
  // A picture that could not be made ready ends the run once all slides were asked.
  const asks = ![...job.pictures.values()].includes(null);
  const faults = [];
  const wrong = [];
  const done = [];
  for (const slide of job.outline.slides) {
    const draws = asks && !faults.length && !wrong.length;
    const one = await drawOne(browser, setting, job, slide, book, { asks, draws });
    faults.push(...one.faults);
    if (one.wrong) wrong.push(one.wrong);
    if (one.png) done.push({ slide, ...one });
  }
  // What the person can put right comes first, as it may well be the reason.
  if (!faults.length && wrong.length) {
    const others = wrong.length > 1 ? `; and so did ${count(wrong.length - 1, "other slide")}` : "";
    throw new Error(`${capital(wrong[0])}${others}. That is a fault of easycarouselkit or of a font, not of your words`);
  }
  return {
    faults,
    notes: notesOf(setting, book, done),
    look: lookOf(setting, book, done),
    slides: done.map(({ slide, png, jpg, seen }) => ({
      number: slide.number, kind: slide.kind, ...png, jpg,
      lines: ownLines(seen.parts),
      pictures: picturesOf(slide).map(({ name }) => name),
      fonts: seen.fonts.map((family) => book.gone.get(family) || family),
    })),
    finished: { setting, slides: done.map(({ slide, section, lines }) => ({ slide, section, lines })) },
  };
}

// The look as carousel.json tells it (contract 12).
function lookOf({ look, brand, from, before }, book, done) {
  const { faces, licenses } = brand.fonts;
  const same = (one, other) => one.toLowerCase() === other.toLowerCase();
  const holds = (range, weight) => {
    const ends = range.split(" ").map(Number);
    return ends[0] <= weight && weight <= ends[ends.length - 1];
  };
  const fonts = [brand.fonts.title, brand.fonts.body].map(({ family, weight }) => {
    const own = faces.filter((face) => same(face.family, family));
    const face = own.find((one) => holds(one.weight, weight)) || own[0];
    const license = licenses.find((one) => same(one.family, family)) || null;
    const drew = book.gone.get(family) || (family === "system-ui" && before.words) || family;
    return { family: drew, weight, file: face ? face.file : null, license };
  });
  const named = numbersOf(done.filter(({ seen }) => seen.named)); // the slides with the name beside the logo
  const mark = done.flatMap(({ seen }) => seen.marks).find((src) => from.has(src));
  return {
    ground: brand.ground, ink: brand.ink, color: look.unused(brand) ? null : brand.color, theme: isDark(brand.ground) ? "dark" : "light",
    fonts: fonts.filter((one, at) => fonts.findIndex((other) => other.family === one.family && other.weight === one.weight) === at),
    logo: mark ? from.get(mark).file : null,
    ...(named.length ? { named } : {}),
  };
}

// ─── what is said about good slides ───────────────────────────────────────

function notesOf({ look, brand, from, set, amiss }, book, done) {
  return [
    ...done.flatMap(({ notes }) => notes),
    ...missingColor(look, brand, done),
    ...longWords(done),
    ...smallPictures(done, from),
    ...cutPictures(done, from),
    ...litPictures(done),
    ...fontNotes(book),
    ...accentNotes(amiss, done),
    ...unseenLogos(done, brand),
    ...wideLogos(done, brand),
    ...withoutMark(done, brand, set),
  ];
}

// A color by hand that is on no slide: it is as good as the page, or the slides there are have no
// field for it. One that is the page's own is on every slide. A brand's color was not asked for.
function missingColor(look, brand, done) {
  const { color, ground, colors } = brand;
  if (colors[0]?.role !== "given" || color === ground) return [];
  if (done.some(({ fields }) => fields.includes(look.fieldsOf(brand).C)) && !look.unused(brand)) return [];
  const single = done.every(({ fields }) => new Set(fields).size < 2);
  const why = look.unused(brand)
    ? `The color ${color} can hardly be told from the ground ${ground}, so no slide has it`
    : `No slide has the color ${color}, as ${single ? `${done.length === 1 ? "this slide has" : "each of these slides has"} one field` : "the small words or the picture on these slides could not be seen on it"}`;
  // With a theme that is not the color's, a ground becomes the color of the words (brand.js). A page
  // that is dark by its ground alone goes with that ground.
  const alone = brand.themed && (brand.theme === "dark") !== isDark(color) ? ", without \"theme\"," : "";
  return [note("brand", `${why}. Give it as "ground"${alone} to have the page in it.`)];
}

// Words that a soft hyphen would help: those with a size of their own, and one that keeps all the
// large words of a cover small. None can part an address, a command, or a gap as [price], for
// which another word comes.
function longWords(done) {
  const own = done.filter(({ got }) => got.long && got.parted === "hyphen");
  const keep = done.filter(({ got }) => got.keeps);
  if (!own.length && !keep.length) return [];
  const said = (all, name) => list(all.map(({ slide, got }) => `${JSON.stringify(shown(got[name]))} on slide ${slide.number}`));
  const told = [];
  const one = own.length === 1;
  const has = one ? "is so long that it has a line and a size of its own" : "are so long that each has a line and a size of its own";
  if (own.length) told.push(`${said(own, "long")} ${has}`);
  if (keep.length) told.push(`${said(keep, "keeps")} ${keep.length === 1 ? "is" : "are"} so long that the large words there are small`);
  const helps = keep.length ? "lets them be larger" : "lets the large words stand as one";
  const words = `${capital(told.join(", and "))}; a soft hyphen (&shy;) in it, where it may be broken, ${helps}.`;
  return [note("words", words, { slide: (own[0] || keep[0]).slide.number })];
}

// Each picture of the finished slides with what it is a copy of.
const everyPicture = (done, from) =>
  done.flatMap(({ slide, seen }) => seen.pictures.map((place) => ({ slide: slide.number, place, one: from.get(place.src) })));

// Such a sentence names six of them at the most. A file keeps its name as it is written.
const sixOf = (said, words) => (said.length > 6 ? `${said.slice(0, 6).join(", ")} ${words} ${said.length - 6} more` : list(said));
const sides = (width, height) => `${grouped(Math.ceil(width))} x ${grouped(Math.ceil(height))}`;

// Pictures drawn larger than they are: their own file has fewer pixels than their place. An
// .svg has none. From one pixel for one on a picture is sharp in every PNG.
function smallPictures(done, from) {
  const all = everyPicture(done, from).filter(({ place, one }) => one.type !== "svg" && one.own.width < place.width - 1);
  if (!all.length) return [];
  const said = all.map(({ slide, place, one }) => {
    const { width, height } = one.own;
    return `${nameOf(one.named)} (slide ${slide}) has ${sides(width, height)} pixels and is drawn ${sides(place.width, place.height)}`;
  });
  const sharp = all.length === 1 ? "one of at least that size is sharp" : "from the size they are drawn at on they are sharp";
  return [note("picture", `Too few pixels: ${sixOf(said, "and")}; ${sharp}.`, { slide: all[0].slide })];
}

function cutPictures(done, from) {
  const all = everyPicture(done, from).filter(({ place }) => Math.max(...place.cut) >= 0.01);
  if (!all.length) return [];
  const said = all.map(({ slide, place, one }) => {
    const cutOff = place.cut[0] >= 0.01 ? "left and right" : "top and bottom";
    return `${Math.round(Math.max(...place.cut) * 100)}% of ${nameOf(one.named)} on slide ${slide} (${cutOff})`;
  });
  const words = `Cut away, as "fill" asks for: ${sixOf(said, "and of")}. Look whether what matters is still there.`;
  return [note("picture", words, { slide: all[0].slide })];
}

// Drawings with dark lines and nothing behind them, on a page that was asked to be dark (slides.js).
function litPictures(done) {
  const all = done.flatMap(({ slide, onLight }) => onLight.map((name) => ({ slide: slide.number, name })));
  if (!all.length) return [];
  const said = sixOf(all.map(({ slide, name }) => `${nameOf(name)} (slide ${slide})`), "and");
  const words = `Too dark to be seen on a dark field, so on a light one: ${said}. With light lines, or a ground of its own, such a picture keeps its slide dark.`;
  return [note("picture", words, { slide: all[0].slide })];
}

function fontNotes({ gone, others }) {
  const notes = [];
  if (gone.size) {
    const names = [...gone.keys()].map(shown);
    const drawn = [...new Set([...gone.values()].map((name) => (name.startsWith(".") ? "the system's font" : shown(name))))];
    const those = names.length === 1 ? `The font ${names[0]} is` : `The fonts ${list(names)} are`;
    const words = `${those} not on this computer, so the slides use ${list(drawn)}. easyfontkit brings the font files of a site.`;
    notes.push(note("font", words));
  }
  const said = [...others].map(([key, letters]) => {
    const [family, name] = key.split("\n").map(shown);
    const all = [...letters];
    const some = all.slice(0, 12).map(shown);
    return { family, words: `${all.length > 12 ? `${some.join(" ")} and ${all.length - 12} more` : some.join(" ")} from ${name}` };
  });
  for (const family of new Set(said.map((one) => one.family))) {
    const letters = list(said.filter((one) => one.family === family).map(({ words }) => words));
    notes.push(note("font", `${family} does not have every letter of these words, so some are drawn in another font: ${letters}.`));
  }
  return notes;
}

// Said where no font of the computer that the kit knows draws the letters as they should be
// (accents.js). Those of the brand's name count where a slide has it. Of the signs
// with their stroke beside them those count that a slide has so.
function accentNotes({ words, name, help }, done) {
  const parts = done.some(({ seen }) => seen.parts.some(({ part }) => part === "name")) ? [words, name] : [words];
  const [beside, strays] = ["beside", "strays"].map((key) => [...new Set(parts.flatMap((part) => part[key]))]);
  const apart = [...new Set(done.flatMap((one) => one.apart))];
  const letters = strays.filter((letter) => !beside.includes(letter));
  const helps = (some, family) => `Give a font that has ${some.length === 1 ? "it" : "them"} as fonts${family ? `, or install one, such as ${family}` : ""}.`;
  const said = [];
  if (beside.length) said.push(`sets the accent of ${eightOf(beside)} beside the letter`);
  if (letters.length) said.push(`has no ${eightOf(letters)}, so ${letters.length === 1 ? "it is" : "they are"} drawn in another font`);
  const notes = said.length ? [note("font", `The font of this computer ${list(said)}. ${helps([...beside, ...letters], help.letters)}`)] : [];
  // This can be the brand's own font.
  if (apart.length) notes.push(note("font", `The font of these words sets the stroke of ${eightOf(apart)} beside the sign. ${helps(apart, help.signs)}`));
  return notes;
}
function eightOf(letters) {
  const some = letters.slice(0, 8).map(shown);
  return letters.length > 8 ? `${some.join(", ")} and ${letters.length - 8} more` : list(some);
}

const numbersOf = (some) => some.map(({ slide }) => slide.number);
function without(bare, done, mark = "logo") {
  if (bare.length === done.length) return `No slide has the ${mark}`;
  return `${capital(slidesOf(numbersOf(bare)))} ${bare.length === 1 ? "is" : "are"} without the ${mark}`;
}

// Where the colors of the logo are not seen on the field it would stand on, that is the reason
// it is not there, and no room for it helps.
function unseenLogos(done, { logo }) {
  if (!logo) return [];
  const helps = 'give another file as "logo", or another "ground" or "theme"';
  const why = `as not all of its colors can be seen on the color there; ${helps}`;
  const told = (some, words) => (some.length ? [note("brand", words(numbersOf(some)), { slide: some[0].slide.number })] : []);
  const has = (all) => (all.length === 1 ? "has" : "have");
  const [gone, named, faint] = [
    done.filter(({ got }) => got.unseen === "all" && !got.logo),
    done.filter(({ got }) => got.unseen === "all" && got.logo),
    done.filter(({ got }) => got.unseen === "some"),
  ];
  return [
    ...told(gone, () => `${without(gone, done)}, ${why}.`),
    ...told(named, (all) => `${capital(slidesOf(all))} ${has(all)} the brand's name in place of the logo, ${why}.`),
    ...told(faint, (all) => `Some colors of the logo can hardly be seen on ${slidesOf(all)}; ${helps}.`),
  ];
}

// One so wide that it would be too low to be read stands on the cover and the end alone (fit.js).
function wideLogos(done, { logo }) {
  const bare = logo ? done.filter(({ got }) => got.tooWide && !got.logo) : [];
  if (!bare.length) return [];
  const why = "it is so wide that it would be too small there to be read";
  const helps = 'one that is less wide, given as "logo", stands on the other kinds too';
  return [note("brand", `${without(bare, done)}: ${why}; ${helps}.`, { slide: bare[0].slide.number })];
}

// The logo, or the brand's name where it has none, which never stands beside a sign (slides.js).
function withoutMark(done, { logo, name }, { sign }) {
  const mark = logo ? "logo" : name && !sign ? "brand's name" : "";
  const bare = mark ? done.filter(({ got }) => !got.logo && got.unseen !== "all" && !got.tooWide) : [];
  if (!bare.length) return [];
  const what = bare.some(({ slide }) => picturesOf(slide).length) ? "the words or the picture need" : "the words need";
  return [note("brand", `${without(bare, done, mark)}, as ${what} its place.`, { slide: bare[0].slide.number })];
}

// ─── the PDF ──────────────────────────────────────────────────────────────

const wayOut = 'give pdf as "pictures", which makes the PDF of pictures of the slides';
// Why one is larger than PDF_MOST, and what helps.
const tooLarge = {
  text: `as a drawing in it takes that much; ${wayOut}`,
  pictures: "as pictures in it that are no JPEG take that much; give them as JPEG, or fewer slides",
};

// One document of all slides, each a page of its exact size, by one of two ways: "text", the
// slides themselves, or "pictures", their pictures at twice the pixels.
async function drawPdf(browser, job, drawn) {
  const { pdf: kind } = job.set;
  if (kind === "none") return null;
  const { setting, slides } = drawn.finished;
  const made = kind === "pictures" ? await pagesOfPictures(browser, setting, slides) : pagesOfText(setting, slides);
  const html = documentOf(made.sections, { ...setting, css: made.css, pages: true });
  const page = await browser.openPage(html, { width: setting.set.width, height: setting.set.height, files: made.files });
  try {
    await page.call("Emulation.setEmulatedMedia", { media: "print" });
    if (kind === "text") sameLines(slides, await page.evaluate("linesOfAll()"));
    const pdf = await printed(page, setting.set, slides.length);
    if (kind === "text") samePlaces(slides, linesOn(pdf));
    const file = job.run.open("carousel.pdf");
    file.write(withoutOrigin(kind === "text" ? withoutWords(pdf) : pdf));
    return { ...file.end(), pages: slides.length, kind };
  } finally {
    await page.close();
  }
}

// The PDF without what its fonts say of whoever bought them.
function withoutWords(pdf) {
  try {
    return withoutFontWords(pdf);
  } catch (err) {
    throw new Error(`${capital(err.message)}; ${wayOut}`);
  }
}

// Every line of the document stands where it stands in its picture: the same words, within
// a pixel. None was seen that did not, in 2,450 layouts of 25 languages.
function sameLines(slides, all) {
  const beside = (one, other) => Math.abs(one.left - other.left) <= 1 && Math.abs(one.right - other.right) <= 1;
  const near = (one, other) => one.text === other.text && beside(one, other) && Math.abs(one.size - other.size) < 0.01;
  const same = (lines, others) => others && lines.length === others.length && lines.every((line, i) => near(line, others[i]));
  const at = slides.findIndex(({ lines }, k) => !same(lines, all[k]));
  if (at < 0 && all.length === slides.length) return;
  throw otherLines(slides[Math.max(0, at)]);
}
const otherLines = ({ slide }) => new Error(`Slide ${slide.number} has other lines in the PDF than in its picture; ${wayOut}`);

// The same asked of the file, as the page does not tell what the printer made of it: Chrome
// once moved the last item of a list out of its page. On its page in the PDF each line has
// letters at the height it stands at in its picture. A line of signs alone may be drawn as a
// picture there, and a file this kit cannot read is not judged.
function samePlaces(slides, pages) {
  const there = ({ text, base }, heights) => !/[\p{L}\p{N}]/u.test(text) || heights.some((height) => Math.abs(height - base) < 2);
  const moved = pages && slides.find(({ lines }, k) => !lines.every((line) => there(line, pages[k] || [])));
  if (moved) throw otherLines(moved);
}

// The slides themselves, with their files, but for an .svg with grain or the like, which has its
// pixels in it (pictures.js).
function pagesOfText({ files, look, pictures }, slides) {
  const printed = [...pictures.values()].filter((one) => one && one.print).map(({ src, print }) => [src, print]);
  return { sections: slides.map(({ section }) => section), files: { ...files, ...Object.fromEntries(printed) }, css: look.css };
}

const escaped = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Every slide drawn once more at twice the pixels, one with a photo as JPEG and any other
// as PNG, so that ten photo slides make 11 MB and not 75.
async function pagesOfPictures(browser, setting, slides) {
  const { set } = setting;
  const { width, height } = set;
  const files = {};
  const sections = [];
  for (const { slide, section } of slides) {
    const photo = picturesOf(slide).map(({ name }) => setting.pictures.get(name)).some(({ type, grain }) => type === "jpeg" || grain);
    const src = `${slide.number}.${photo ? "jpg" : "png"}`;
    const page = await browser.openPage(alone(setting, section), { width, height, files: setting.files });
    try {
      await page.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
      await page.evaluate("settled()");
      const doubled = { width: width * 2, height: height * 2 };
      files[src] = photo
        ? { bytes: await shoot(page, set, { format: "jpeg", quality: JPEG }), mime: "image/jpeg" }
        : { bytes: checkedPng(await shoot(page, set), doubled, slide.number), mime: "image/png" };
    } finally {
      await page.close();
    }
    sections.push(`<section><img src="${src}" alt="${escaped(altOf(slide))}"></section>`);
  }
  return { sections, files: { ...filesOf([]), ...files }, css: `section,img{display:block;width:${width}px;height:${height}px}` };
}

// The page printed, as the bytes of a PDF. Paper of a point for each pixel of the slide, with the page
// drawn 4/3 as large, as a pixel is 3/4 of a point: the plain way, by @page, rounds the paper
// up and leaves a white line at the foot. Chrome hands it over piece by piece, and the whole
// of it is kept until its end is there, which says where everything in it is, or until it is
// larger than any place takes and than a run has room for.
async function printed(page, { width, height, pdf }, pages) {
  const { stream } = await page.call("Page.printToPDF", {
    paperWidth: width / 72, paperHeight: height / 72, scale: 4 / 3, preferCSSPageSize: false, printBackground: true,
    marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, generateTaggedPDF: true, transferMode: "ReturnAsStream",
  }, PRINT);
  const counted = pageCounter(width, height);
  const pieces = [];
  let size = 0;
  await page.stream(stream, (piece) => {
    size += piece.length;
    if (size > PDF_MOST) throw new Error(`The PDF comes to more than ${PDF_MOST / 1048576} MiB, ${tooLarge[pdf]}`);
    counted.take(piece);
    pieces.push(piece);
  });
  const { found, sized } = counted;
  if (found() !== pages || sized() !== pages) {
    throw new Error(`the PDF came out with ${count(sized(), "page")} of the slides' size in place of ${pages}; ${wayOut}`);
  }
  return Buffer.concat(pieces);
}

// Counts the pages of a PDF of Chrome's as it goes by, and those of this size. Chrome writes
// the description of each page in plain text; the end of a piece is kept for the next, as a
// word can lie across both.
function pageCounter(width, height) {
  const KEEP = 64;
  let rest = "";
  let all = 0;
  let right = 0;
  const box = new RegExp(`/MediaBox \\[0 0 ${width}(?:\\.0+)? ${height}(?:\\.0+)?\\]`, "g");
  const ends = (text, pattern, from) => [...text.matchAll(pattern)].filter((one) => one.index + one[0].length > from).length;
  return {
    take(piece) {
      const text = rest + piece.toString("latin1");
      all += ends(text, /\/Type \/Page\W/g, rest.length);
      right += ends(text, box, rest.length);
      rest = text.slice(-KEEP);
    },
    found: () => all,
    sized: () => right,
  };
}

// ─── the sheets ───────────────────────────────────────────────────────────

// A sheet is for whoever cannot open 12 files: an assistant that gets it as a picture, and
// a person before posting. Such a picture may not be larger than this (design 5).
const SHEET = { side: 1280, bytes: 150 * 1024, across: 4, gap: 14, label: 34 };
// Quality goes down first, then the size, as small words are lost by size sooner.
const QUALITIES = [88, 80, 72, 64, 56, 48];
const SIZES = [1, 0.86, 0.74, 0.64, 0.55, 0.45, 0.35];

// The sides of a sheet of so many slides, each as large as it may be.
function sheetOf(many, { width, height }) {
  const across = Math.min(SHEET.across, many);
  const down = Math.ceil(many / across);
  const room = (count, extra) => (SHEET.side - SHEET.gap * (count + 1) - extra * count) / count;
  const wide = Math.floor(Math.min(room(across, 0), (room(down, SHEET.label) * width) / height, width / 2));
  const high = Math.round((wide * height) / width);
  return {
    wide, high, across,
    width: across * (wide + SHEET.gap) + SHEET.gap,
    height: down * (high + SHEET.label + SHEET.gap) + SHEET.gap,
  };
}

function sheetHtml(slides, { wide, high, across }) {
  const css = [
    "body{margin:0;background:#d8d8d8;color:#111}",
    `main{display:grid;grid-template-columns:repeat(${across},${wide}px);gap:${SHEET.gap}px;padding:${SHEET.gap}px}`,
    `figure{margin:0}img{display:block;width:${wide}px;height:${high}px}`,
    `figcaption{height:${SHEET.label}px;font:700 24px/${SHEET.label}px system-ui,sans-serif;text-align:center}`,
  ].join("");
  const all = slides.map(({ number, file }) => `<figure><figcaption>${number}</figcaption><img src="${file}" alt=""></figure>`).join("");
  const head = `<meta charset="utf-8"><title>Slides</title><style>${css}</style>`;
  return `<!doctype html><html lang="en"><head>${head}</head><body><main>${all}</main></body></html>`;
}

// The slides with their numbers, 4 in a row and 12 a sheet, or 8 at 9:16.
async function drawSheets(browser, job, drawn) {
  const { shape } = job.set;
  const most = shape === "9:16" ? 8 : 12;
  const sheets = [];
  for (let at = 0; at < drawn.slides.length; at += most) {
    const slides = drawn.slides.slice(at, at + most);
    const sides = sheetOf(slides.length, job.set);
    const files = Object.fromEntries(slides.map(({ file }) => [file, { bytes: job.run.read(file), mime: "image/png" }]));
    const page = await browser.openPage(sheetHtml(slides, sides), { width: sides.width, height: sides.height, files });
    try {
      sheets.push(job.run.write(at ? `sheet-${at / most + 1}.jpg` : "sheet.jpg", await lightest(page, sides)));
    } finally {
      await page.close();
    }
  }
  return sheets;
}

// The best picture of a page that is no larger than a sheet may be.
async function lightest(page, sides) {
  let bytes = null;
  for (const scale of SIZES) {
    for (const quality of scale === 1 ? QUALITIES : QUALITIES.slice(-2)) {
      bytes = await shoot(page, sides, { format: "jpeg", quality, scale });
      if (bytes.length <= SHEET.bytes) return bytes;
    }
  }
  return bytes;
}

module.exports = { PDF_MOST, SHEET, drawSlides, drawPdf, drawSheets, sheetOf, pageCounter, lineOf, brokenBy };
