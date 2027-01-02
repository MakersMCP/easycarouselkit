"use strict";

// The texts people and assistants go by, README.md, SKILL.md and --help, held to the code:
// every option, place, shape and bound in them is one a run knows, their examples are taken
// as they stand, the files they name are those a run writes, and each message SKILL.md
// answers is one the kit has.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { dir, CLI, LIB, WITHOUT_CHROME, withParams } = require("./helpers");
const { USAGE, VALUED_NAMES, build, readObject, readArgv } = require("../skills/easycarouselkit/scripts/easycarouselkit");
const lib = (name) => require(path.join(LIB, name));
const { PLACE_NAMES, SHAPES, SIGN_LETTERS, OUTLINE_MOST } = lib("call");
const { KINDS, SLIDES, PICTURES, read } = lib("outline");
const { OLDEST } = lib("chrome");
const { READ } = lib("places");
const { measure } = lib("picturefile");
const { BYTES_MOST, SVG_MOST, SVG_PARTS, TOGETHER_MOST, SVG_TOGETHER_MOST, SVG_PARTS_TOGETHER } = lib("pictures");
const { PDF_MOST } = lib("draw");
const { grouped } = lib("text");

const root = path.join(__dirname, "..");
const text = (name) => fs.readFileSync(path.join(root, name), "utf8");
const README = text("README.md");
const SKILL = text("skills/easycarouselkit/SKILL.md");
const mib = (bytes) => `${bytes / 1048576} MiB`;
const flat = (words) => words.replace(/\s+/g, " ");
const TEXTS = Object.entries({ "README.md": README, "SKILL.md": SKILL, "--help": USAGE }).map(([name, words]) => [name, flat(words)]);
// The blocks of code of a Markdown text that say they are of a language.
const blocks = (words, language) => [...words.matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)].filter(([, of]) => of === language).map(([, , inside]) => inside);

test("every option is in --help, in README.md word for word as there, and in SKILL.md by its name in the parameters", () => {
  const listed = (words) => [...words.matchAll(/^ {2}--([a-z]+)/gm)].map(([, name]) => name);
  assert.deepEqual(listed(USAGE), [...VALUED_NAMES, "json"]);
  const options = USAGE.slice(USAGE.indexOf("  --brand <dir>"), USAGE.indexOf("  -h, --help"));
  assert.ok(README.includes(options), "README.md has other options than --help: paste them again");
  for (const name of ["outline", ...VALUED_NAMES, "json"]) assert.match(SKILL, new RegExp(`\`${name}\``), name);
});

test("the places, the shapes, the kinds and the bounds stand in each text as the code has them", () => {
  const all = (words, names) => names.filter((name) => !new RegExp(`(?<![\\w:])${name}(?![\\w:])`, "i").test(words));
  for (const [name, words] of TEXTS) {
    assert.deepEqual(all(words, [...SHAPES.keys()]), [], name);
    assert.deepEqual(all(words, KINDS), [], name);
    assert.deepEqual(all(words, PLACE_NAMES), [], name);
    assert.match(words, new RegExp(`\\b${SLIDES} slides\\b`), name);
    assert.match(words, new RegExp(`at most ${SIGN_LETTERS} letters`), name);
    assert.match(words, new RegExp(`Chrome ${OLDEST} or newer, or a Chromium, Edge or Brave of the same age`), name);
    assert.match(words, new RegExp(`Node(?:\\.js)? ${JSON.parse(text("package.json")).engines.node.replace(">=", "")} or newer`), name);
  }
  assert.ok(README.includes(`at most ${OUTLINE_MOST / 1024} KiB, ${SLIDES} slides and ${PICTURES} pictures`));
  assert.ok(README.includes(`at most ${mib(BYTES_MOST)} and 50 million pixels (an SVG ${mib(SVG_MOST)} and ${grouped(SVG_PARTS)} parts)`));
  assert.ok(README.includes(`together may hold ${mib(TOGETHER_MOST)} as they are made ready`));
  assert.ok(README.includes(`its SVG files ${mib(SVG_TOGETHER_MOST)} and ${grouped(SVG_PARTS_TOGETHER)} parts`));
  assert.ok(SKILL.includes(`more than ${mib(TOGETHER_MOST)}.`));
  assert.ok(README.includes(`A PDF of more than ${mib(PDF_MOST)} is not written.`));
  assert.ok(README.includes(READ), "the day the places were read on");
});

test("README.md and SKILL.md have the same table of kinds, and each row's bound is the one a run refuses past", () => {
  const rows = (words) => words.split("\n").filter((line) => /^\| [`t]/.test(line)).map((line) => line.split(" | ").at(-1).replace(/ \|$/, ""));
  assert.deepEqual(rows(README), rows(SKILL));
  assert.deepEqual(rows(SKILL), [
    "2 lines", "4 lines", "7 items, a line above them and one under them", "2 lines", "4 lines, 2 for who", "1 picture, 1 line",
    "4 lines or items a half, or a picture with 1 line",
  ]);
  const lines = (count, sign = "") => Array.from({ length: count }, (_, i) => `${sign}Line ${"abcdefghij"[i]}`).join("\n");
  const refused = (words) => read(words, { lang: "en" }).faults.length > 0;
  const holds = (make, most) => {
    assert.equal(refused(make(most)), false, make(most));
    assert.equal(refused(make(most + 1)), true, make(most + 1));
  };
  const last = "\n\n# The end";
  holds((count) => `# cover: Find it\n${lines(count)}${last}`, 2);
  holds((count) => `# Find it\n\n# end: Ask us\n${lines(count)}`, 2);
  holds((count) => `# Find it\n\n# text: Water\n${lines(count)}${last}`, 4);
  holds((count) => `# Find it\n${lines(count, "- ")}${last}`, 7);
  holds((count) => `# Find it\n${lines(count)}\n- One\n- Two\n${lines(count)}${last}`, 1);
  holds((count) => `# Find it\n\n# 31 litres\n${lines(count)}${last}`.replace("# 31", "# number: 31"), 2);
  holds((count) => `# Find it\n\n---\n${lines(count, "> ")}${last}`, 4);
  holds((count) => `# Find it\n\n---\n> So it was.\n${lines(count)}${last}`, 2);
  holds((count) => `# Find it\n\n# See\n${lines(count)}\n![A tap](tap.png)${last}`, 1);
  holds((count) => `# Find it\n\n# See\n${"![A tap](tap.png)\n".repeat(count)}${last}`, 1);
  holds((count) => `# Which\n## This\n${lines(count)}\n## That\n${lines(count)}${last}`, 4);
  holds((count) => `# Which\n## This\n![A](a.png)\n${lines(count)}\n## That\n![B](b.png)${last}`, 1);
  holds((count) => `${"# Find it\n\n".repeat(count)}`, SLIDES);
});

test("the outlines and the parameters in README.md and SKILL.md are taken as they stand", () => {
  for (const [name, words, kinds] of [
    ["README.md", README, ["cover", "list", "number", "end"]],
    ["SKILL.md", SKILL, ["cover", "text", "list", "number", "quote", "end"]],
  ]) {
    const [outline, ...more] = blocks(words, "markdown");
    assert.deepEqual(more, [], name);
    const { slides, faults, notes, lang } = read(outline, {});
    assert.deepEqual([faults, notes, lang], [[], [], "en"], name);
    assert.deepEqual(slides.map(({ kind }) => kind), kinds, name);
    const objects = blocks(words, "json").map((inside) => JSON.parse(inside));
    assert.ok(objects.length, name);
    for (const object of objects) build(readObject(object));
  }
  // Those inside a sentence too.
  const inline = [...SKILL.matchAll(/`(\{"[^`]*\})`/g)].map(([, inside]) => JSON.parse(inside));
  assert.ok(inline.length >= 2);
  for (const object of inline) build(readObject(object));
  // And the commands with flags, as a shell splits them.
  const commands = [...README.matchAll(/^npx easycarouselkit@latest (\S+\.md .*)$/gm)].map(([, args]) => args.split(" "));
  assert.equal(commands.length, 2);
  for (const argv of commands) build(readArgv(argv));
});

test("each message SKILL.md answers is one the kit has, in these words", () => {
  const sources = fs.readdirSync(LIB).filter((name) => name.endsWith(".js")).map((name) => fs.readFileSync(path.join(LIB, name), "utf8"));
  const code = [fs.readFileSync(CLI, "utf8"), ...sources].join("\n");
  const answers = SKILL.split("## When it goes wrong")[1].split("## Limits")[0];
  const said = [...answers.replace(/`[^`]*`/g, "").matchAll(/"([^"]+)"/g)].map(([, words]) => words);
  assert.ok(said.length > 15, String(said.length));
  // Some are put together of what stands around a value or a choice of words.
  const made = new Map([
    ["words need 4.5:1", "words need ${READS}:1"],
    ["holds carousel.json already", "already, and a run replaces nothing"],
    ["is not on this computer", "on this computer, so the slides use"],
    ["is a HEIC photo", "a HEIC photo"],
    ["holds no fonts.css", "holds no fonts.css"],
    ["without the logo", "without the ${mark}"],
    ["without the brand's name", "without the ${mark}"],
  ]);
  for (const words of said) assert.ok(code.includes(made.get(words) || words), words);
});

test("each text says which logo has the brand's name beside it, on which slides, and how a call leaves the name out", () => {
  const entry = (name) => flat(USAGE.slice(USAGE.indexOf(`  --${name} <`)).split(/\n(?= {2}--)/)[0]);
  assert.match(entry("brand"), /A logo of it without words, about as wide as high, has the brand's name beside it on a cover, an end and a card, .* no --sign$/);
  assert.match(entry("logo"), /A logo given here has no name beside it$/);
  assert.match(flat(README), /has the brand's name beside it on a cover, an end and a single card, .*; a logo given by hand has none beside it, and no logo has one where there is a `--sign`/);
  assert.match(SKILL, /gets the brand's name beside it on a cover, an end and a single card, .*; one given as `logo` gets none, and none stands there where there is a `sign`/);
  // The name comes from brand.json as it stands, and the logo may hold it in a form the kit does not see.
  assert.match(SKILL.split("## Look before you hand it over")[1], /is it the brand's and not the title of a page, and is it not in the logo already \(else give the logo's file as `logo`/);
});

test("each text says before the call what an .svg logo with words needs, as a run refuses it", () => {
  for (const [name, words] of TEXTS) {
    const logo = words.slice(words.search(/--logo <file>|`logo` is an SVG/));
    assert.match(logo.slice(0, 420), /SVG (?:have to be|whose words are neither) outlines (?:or|nor) have their font in the file.*give a PNG/, name);
  }
});

test("the files README.md lists are those a run writes, and no others", { skip: WITHOUT_CHROME }, () => {
  const outline = blocks(README, "markdown")[0];
  const made = withParams({ outline, for: ["linkedin", "tiktok"] });
  assert.equal(made.status, 0, made.stderr);
  const [, folder] = /^4 slides of 1080 x 1350 in (\S+), with /.exec(made.stdout);
  const list = README.split("## What you get")[1].split("```")[1];
  assert.ok(list.startsWith(`\n${folder}/\n  01.png ... 04.png `), folder);
  const top = [...list.matchAll(/^ {2}(\w+)[./]/gm)].map(([, name]) => name).sort();
  const there = [...new Set(fs.readdirSync(path.join(dir, folder)).map((name) => name.split(".")[0]))].sort();
  assert.deepEqual([...new Set(["02", "03", "04", ...top])].sort(), there);
  const slides = JSON.parse(fs.readFileSync(path.join(dir, folder, "carousel.json"), "utf8")).slides;
  assert.deepEqual(slides.map(({ jpg }) => jpg.file), ["jpg/01.jpg", "jpg/02.jpg", "jpg/03.jpg", "jpg/04.jpg"]);
  assert.ok(SKILL.includes("sheet-2.jpg") && README.includes("sheet-2.jpg"));
});

test("one description stands in every file that has one, and the texts have no long dash", () => {
  const { description } = JSON.parse(text("package.json"));
  assert.equal(README.split("\n").find((line) => line.startsWith("Lay ")), description);
  assert.equal(JSON.parse(text("context7.json")).description, description);
  for (const [name, words] of TEXTS) assert.doesNotMatch(words, /[\u2013\u2014]/, name);
  const [, front] = /^---\nname: easycarouselkit\ndescription: (.+)\n---\n/.exec(SKILL);
  assert.ok(front.length <= 1024, `${front.length} characters, and stores take 1,024`);
});

test("README.md's picture is there, said in words, small, and not in npm's package; its outlines name no real shop", () => {
  const pictures = [...README.matchAll(/!\[([^\]]*)\]\((\.github\/assets\/[^)]+)\)/g)];
  assert.equal(pictures.length, 1);
  const [[, words, file]] = pictures;
  assert.ok(words.length > 100, words);
  const bytes = fs.readFileSync(path.join(root, file));
  assert.ok(bytes.length < 400_000, `${bytes.length} bytes`);
  const { width, height } = measure(bytes, "png");
  assert.ok(width >= 1660 && width > height, `${width} x ${height}`); // twice the width GitHub shows it at
  // npm takes these, package.json and nothing else.
  assert.deepEqual(JSON.parse(text("package.json")).files, ["skills", "cordis.patch.yml", "README.md", "LICENSE"]);
  assert.equal(fs.existsSync(path.join(root, ".npmignore")), false);
  const outlines = fs.readdirSync(path.join(__dirname, "fixtures/readme")).filter((name) => name.endsWith(".md"));
  assert.deepEqual(outlines, ["hopla.md", "makersmcp.md", "tidewell.md"]);
  for (const name of outlines) {
    const outline = text(`test/fixtures/readme/${name}`);
    assert.deepEqual(read(outline, {}).faults, [], name);
    assert.match(outline, /\n(\w+\.example|makersmcp\.com)\n$/, name);
  }
  assert.equal(text("test/fixtures/readme/tidewell.md"), blocks(README, "markdown")[0]);
});
