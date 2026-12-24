"use strict";

// lib/fit.js in Chrome: what it tries before it says that the words of a slide do not fit, and
// that what it says then is true.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { open, close, drawn, wrongWith, shortened, words } = require("./look-helpers");
const { tooMany } = require(path.join(LIB, "fit"));

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

test("words that are too many are told by their number and the first of them, and cut there the slide fits", chrome, async () => {
  const cases = [
    ["line", `# text: We moved one step at a time\n${words(12)}\n\n${words(200)}\n\n${words(9)}`],
    ["large", `# text: ${words(200)}`],
    ["quote", `# quote:\n> ${words(200)}\nIlse Brandt`],
    ["item", `# list: What it does\n- ${words(9)}\n- ${words(200)}\n- ${words(8)}`],
    ["line", `# compare: Then and now\n## Then\n${words(200)}\n## Now\n${words(8)}`],
    ["line", `# compare: Then and now\n## Then\n${words(200)}\n## Now\n${words(8)}`, "9:16"], // nothing under the place's own words
  ];
  for (const [part, outline, shape = "1:1"] of cases) {
    const got = await drawn(outline, { shape });
    const say = outline.slice(0, 30);
    assert.ok(got.fault, say);
    assert.deepEqual([got.fault.part, got.parts, got.plan], [part, [], ""], say);
    const large = ["large", "quote"].includes(part);
    const { slide, count } = shortened(got.slide, got.fault, large);
    // Its two numbers are the words it speaks of, and those it names stand where they are cut.
    assert.equal(got.fault.fits + got.fault.over, count, say);
    const less = await drawn(slide, { shape });
    assert.equal(less.fault, null, `${say}: ${JSON.stringify(got.fault)}`);
    assert.deepEqual(wrongWith(less), [], say);
    // It is no more than has to go: with a tenth of them back, it does not fit again.
    const { slide: more } = shortened(got.slide, { over: Math.floor(got.fault.over - Math.max(2, got.fault.fits / 10)) }, large);
    assert.ok((await drawn(more, { shape })).fault, say);
  }
});

test("the words of a fault are a part of a sentence, right for one word and for a large line", () => {
  assert.equal(
    tooMany({ over: 23, from: "Nobody opens another window", fits: 44, part: "item" }),
    '23 words too many, from "Nobody opens another window" on; at the smallest size 44 words fit under this large line',
  );
  assert.equal(
    tooMany({ over: 1, from: "window", fits: 1, part: "large" }),
    '1 word too many, from "window" on; at the smallest size 1 word fits on this slide',
  );
});

// Between two backticks &shy; is five letters more, and in an address a hyphen makes another address.
test("a command and an address that are wider than their place are never told to take a soft hyphen", chrome, async () => {
  const wide = "hopla_with_a_very_long_name_that_nobody_can_break_anywhere_at_all";
  const told = async (words, lang = "en") => {
    const { fault } = await drawn(`# text: Install\n${words}`, { lang });
    assert.equal(fault.wide, true, words);
    return tooMany(fault).replace(/^the word ".*" is wider than its place at the smallest size; /, "");
  };
  assert.equal(await told(`\`npx ${wide}\``), "write it shorter, or as two commands with <br> between them");
  const address = "https://averyveryverylongsubdomainofabakery.tidewellbakeryattheoldharbour.example";
  for (const words of [address, `[${wide}]`]) assert.equal(await told(words), "write it shorter, or break it with <br>", words);
  // Japanese has no hyphen at a line's end.
  assert.equal(await told("アイスクリーム".repeat(8), "ja"), "write it shorter, or break it with <br>");
  assert.equal(await told("Donaudampfschifffahrt".repeat(4), "de"), "write &shy; where it may be broken");
  // And what it says helps.
  for (const words of [`\`npx ${wide.slice(0, 30)}\`<br>\`${wide.slice(30)}\``, address.replace("bakery.", "bakery.<br>")]) {
    const got = await drawn(`# text: Install\n${words}`);
    assert.deepEqual(wrongWith(got), [], words);
  }
});

test("a word that is quoted in a fault is cut where it is longer than a line of the answer", () => {
  assert.ok(tooMany({ over: 3, from: "a".repeat(60_000), fits: 4, part: "line" }).length < 200);
});

test("before that, sizes go down to 40 px, a color that carries large words alone goes, then distances shrink", chrome, async () => {
  const seen = [];
  const sizes = [];
  for (let count = 10; ; count += 10) {
    const got = await drawn(`# text: Slow is cheaper\n${words(count)}`, { on: "mud", shape: "1:1" });
    if (got.fault) break;
    assert.deepEqual(wrongWith(got), [], `${count} words`);
    const { size, left } = got.lines.find(({ part }) => part === "line");
    const { color } = got.fields.at(-1);
    if (color === "#8a7f78") assert.ok(size >= 64, `${count} words at ${size}`);
    const say = color === "#8a7f78" ? "its color" : left > 75 ? "another field" : "less air";
    if (seen.at(-1) !== say) seen.push(say);
    sizes.push(size);
  }
  assert.deepEqual(seen, ["its color", "another field", "less air"]);
  assert.deepEqual(sizes, [...sizes].sort((a, b) => b - a));
  assert.equal(sizes.at(-1), 40);
});

test("an upright picture gives its place beside the words up before they are refused, an address breaks at a slash", chrome, async () => {
  const got = await drawn(`# picture: ${words(40)}\nafter one night\n![x](phone.png)`);
  assert.deepEqual(wrongWith(got), []);
  assert.equal(got.plan, "stand");
  const address = "bakery.example/recipes/longnight/ryeandoat/whattodowhenitfails/parttwo/questions";
  const end = await drawn(`# end: Read on\n${address}`);
  assert.deepEqual(wrongWith(end), []);
  const { lines } = end.parts.find(({ part }) => part === "line");
  assert.ok(lines.length > 1 && lines.slice(0, -1).every((line) => line.endsWith("/")), lines.join(" "));
  // Where even its longest piece is wider than the slide nothing is broken inside a word.
  const { fault } = await drawn(`# end: Read on\n${"a".repeat(90)}`);
  assert.deepEqual([fault.fits, fault.over, fault.wide], [0, 1, true]);
});

test("a word wider than its place is told as that, as no cut of the others helps, and only so much of it is quoted", chrome, async () => {
  const long = "Donaudampfschifffahrtsgesellschaftskapitänsmützenhalterung";
  const many = `Baked at night by ${long} in the old harbour`;
  for (const outline of [`# text: Bread\n${long}`, `# text: Bread\n${many}`, `# text: ${long.repeat(2)}`]) {
    const { fault } = await drawn(outline, { lang: "de" });
    assert.equal(fault.wide, true, outline);
    assert.match(tooMany(fault), /^the word "Donaudampf[^"]*" is wider than its place at the smallest size; write &shy; where it may be /);
  }
  assert.equal((await drawn(`# text: ${words(200)}`)).fault.wide, false);
  const { fault } = await drawn(`# text: Bread\n${"a".repeat(60_000)}`);
  assert.ok(tooMany(fault).length < 200, String(tooMany(fault).length));
});

// 20,001 signs of Chinese kept the search busy for more than a minute.
test("texts no slide could hold are refused as soon as others, and all their words are counted", chrome, async () => {
  const texts = {
    Chinese: [`# text: 面包\n${"面包等了一夜".repeat(3333)}。`, "zh-Hans", 9_000],
    Thai: [`# text: ขนมปัง\n${"ขนมปังร้อน".repeat(2250)}`, "th", 4_000],
    English: [`# text: Bread\n${words(12_000)}`, "en", 12_000],
    "a large line": [`# text: ${words(12_000)}`, "en", 12_000],
  };
  for (const [say, [outline, lang, least]] of Object.entries(texts)) {
    const got = await drawn(outline, { lang });
    assert.ok(got.took < 15_000, `${say} took ${Math.round(got.took)} ms`);
    assert.ok(got.fault.fits > 5 && got.fault.fits + got.fault.over >= least, `${say}: ${JSON.stringify(got.fault)}`);
    if (lang === "en") assert.equal(got.fault.fits + got.fault.over, least, say);
  }
});

test("a slide is fitted within a second and refused within four, however many words it has", chrome, async () => {
  for (const count of [40, 90, 400]) {
    const got = await drawn(`# list: What it does\n${Array.from({ length: 7 }, () => `- ${words(Math.ceil(count / 7))}`).join("\n")}`);
    assert.ok(got.took < (got.fault ? 4000 : 1000), `${count} words took ${Math.round(got.took)} ms`);
  }
});
