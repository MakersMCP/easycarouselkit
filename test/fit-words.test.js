"use strict";

// lib/fit.js in Chrome: how it breaks lines, and the scripts that do not go from left to right
// or have no spaces. The test font has Latin letters alone, so the others are drawn in what
// this computer has, or as boxes; what is held here is true of both.

const assert = require("node:assert/strict");
const test = require("node:test");
const { WITHOUT_CHROME } = require("./helpers");
const { open, close, drawn, wrongWith } = require("./look-helpers");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const near = (one, other, by = 1.5) => assert.ok(Math.abs(one - other) <= by, `${one} is not ${other}`);
const linesOf = (got, part) => got.parts.filter((one) => one.part === part).map(({ lines }) => lines);
const drawnLines = (got, part) => got.lines.filter((one) => one.part === part);

// Each breaks another way once the cost it is here for is taken away.
const BREAKS = {
  "a figure stays with what it counts": "It took / 12 loaves / and 3 nights / to learn it",
  "a small word goes with the next one": "In 2019 / we baked / 300 loaves / in one week",
  "a line does not hold the tail of one phrase and the head of another": "Flour, / water and salt / make bread, / nothing more",
  "a sentence has its own lines": "Buy less flour. / Bake more often. / Waste nothing",
  "an article, an adjective and their word are not torn": "A small bakery / in the old harbour / bakes at night",
  "no word stands alone at the end": "Bake a small / loaf first, / then a / larger one",
};

test("a line ends where a phrase does, where that costs a step of size at most", chrome, async () => {
  for (const [rule, lines] of Object.entries(BREAKS)) {
    const [large] = linesOf(await drawn(`# text: ${lines.replaceAll(" / ", " ")}\nEvery day`, { on: "none" }), "large");
    assert.equal(large.join(" / "), lines, rule);
  }
});

// The costs that no case above needs. Each text comes out worse where its cost is left out:
// "The oven / is hot. Put the / bread in now", "When / it smells / right, open / the oven",
// "Rye, / oat, / wheat" and "Vollkorn- / mehl ist / besser".
const COSTS = {
  "a sentence ends its line, a step smaller": [
    "# text: The oven is hot. Put the bread in now\nEvery day", "1:1", "The oven is hot. / Put the bread / in now",
  ],
  "a line rather ends at a comma": [
    "# text: When it smells right, open the oven\nEvery day", "4:5", "When it / smells right, / open / the oven",
  ],
  "three words are no stair of three lines": ["# text: Rye, oat, wheat", "4:5", "Rye, oat, / wheat"],
  "a word that fits whole is not broken at its soft hyphen": [
    "# text: Vollkorn&shy;mehl ist besser\nJeden Tag", "4:5", "Vollkornmehl / ist besser",
  ],
};

test("smaller letters are taken for lines that end well, by each cost of a break", chrome, async () => {
  for (const [rule, [outline, shape, lines]] of Object.entries(COSTS)) {
    const [large] = linesOf(await drawn(outline, { on: "none", shape, lang: outline.includes("&shy;") ? "de" : "en" }), "large");
    assert.equal(large.join(" / "), lines, rule);
  }
});

// Each was broken between a number and its unit, "1,240 / ms", or its sign, "US$ / 12". No sign is
// here that the test font lacks, as "₺": another font's width would decide the lines.
const MEASURES = [
  ["We cut it from / 1,240 ms to / 38 ms", "1:1"], ["1,240 ms / to 38 ms", "9:16"], ["The bread / is ready / in 20 min / at home", "1:1"],
  ["Only / 5 % / is lost", "4:5"], ["Bread for / US$ 12 / a loaf", "4:5"], ["In 2024 / $ 12 / bought / a loaf", "9:16"],
  ["Von 1.240 ms / auf 38 ms in / einer Woche", "4:5", "de"], ["Der Ofen wird / 280 °C heiß", "1:1", "de"],
  ["Umsatz: / 3,5 Mio. € / im Jahr", "1:1", "de"], ["Il a 10 k€ / de dettes", "4:5", "fr"], ["Ganamos / 12 M € / en 2019", "1:1", "es"],
  ["Nous / avons livré / 10 000 kg / de pain", "4:5", "fr"], ["Loyer / 12 500 € / par mois", "4:5", "fr"],
  ["Fatura / 12.500 € yerine / 9.800 € oldu", "4:5", "tr"], ["Her gün / 3 kg'dan / fazla ekmek", "4:5", "tr"],
  ["Ekmekte / % 40 / indirim var", "4:5", "tr"],
];

// Lines as they were before units were held: what looks like a unit is a word of the slide's
// language, or of one of them all where none is known, or the beginning of another word.
const NO_MEASURES = [
  ["A los 40 / mi madre / volvió a / estudiar", "4:5", "es"], ["A los 40 / mi madre / volvió a / estudiar", "4:5", ""],
  ["Luca a 30 / ha cambiato / vita e lavoro", "4:5", "it"], ["Luca a 30 / ha cambiato / vita e lavoro", "4:5", ""],
  ["U 30 / s dvoje / djece / na put", "9:16", "hr"], ["Som 30 / min första / egna butik", "1:1", "sv"],
  ["Top 10 / T shirts / for the / summer", "4:5"], ["Buy 3 / t-shirts / for the / team", "9:16"],
  ["Nel 2019 / ha aperto / il forno", "1:1", "it"], ["In 2019 / A Bakery / Opened", "4:5"], ["Our 3 / M shirts / are back", "4:5"],
  ["En 2019 / l'équipe / a grandi", "4:5", "fr"],
];

test("a number stands in one line with its unit, its percent and its sign of money, and a word behind it is no unit", chrome, async () => {
  for (const [lines, shape, lang = "en"] of [...MEASURES, ...NO_MEASURES]) {
    const [large] = linesOf(await drawn(`# text: ${lines.replaceAll(" / ", " ")}\nEvery day`, { on: "none", shape, lang }), "large");
    assert.equal(large.join(" / "), lines, `${shape} ${lang}`);
  }
});

test("a poem keeps its lines, and an empty line of it stays one", chrome, async () => {
  const poem = ["Four floors, no lift,", "a dog behind the door,", "and then a glass of water", "from somebody I had never met."];
  const got = await drawn(`# quote:\n${poem.map((line) => `> ${line}`).join("\n")}\nIlse Brandt`);
  assert.deepEqual(wrongWith(got), []);
  assert.deepEqual(linesOf(got, "quote"), [poem]);
  const parted = await drawn("# quote:\n> Flour, water,\n> salt.\n>\n> Then a night.");
  assert.deepEqual(wrongWith(parted), []);
  assert.deepEqual(linesOf(parted, "quote"), [["Flour, water,", "salt.", "Then a night."]]);
  const [a, b, c] = drawnLines(parted, "quote").map(({ base }) => base);
  assert.ok(c - b > (b - a) * 1.3, `${b - a} and ${c - b}`);
});

test("the opening mark of a quote of several lines hangs outside the edge its words stand on", chrome, async () => {
  const got = await drawn("# quote:\n> “The dough is ready when it says so, and it says so by its smell.”\nIlse Brandt");
  const [first, ...others] = drawnLines(got, "quote");
  assert.ok(others.length && first.left < 80 - 10 && first.left > 80 - 67);
  for (const one of others) near(one.left, 80, 6);
});

test("a word far longer than the others gets a line and a size of its own, is told, and is not broken", chrome, async () => {
  const got = await drawn("# text: Unsere Backwarenverkaufsstellen sind auf\nab sechs Uhr", { lang: "de" });
  assert.deepEqual(wrongWith(got), []);
  assert.equal(got.long, "Backwarenverkaufsstellen");
  const { lines, size } = got.parts.find(({ part }) => part === "large");
  assert.equal(size.length, lines.length);
  const own = lines.indexOf("Backwarenverkaufsstellen");
  const others = [...new Set(size.filter((_, at) => at !== own))];
  assert.equal(others.length, 1);
  assert.ok(others[0] >= size[own] * 1.4 && others[0] <= size[own] * 2.1);
  // A soft hyphen is better: the word breaks there, a hyphen is drawn, and all have one size.
  const soft = await drawn("# text: Unsere Backwaren&shy;verkaufs&shy;stellen sind auf\nab sechs Uhr", { lang: "de" });
  assert.deepEqual(wrongWith(soft), []);
  assert.equal(soft.long, "");
  const large = soft.parts.find(({ part }) => part === "large");
  assert.ok(large.lines.some((line) => /Backwaren(?:verkaufs)?-$/.test(line)), large.lines.join(" / "));
  assert.ok(large.size > size[own]);
  assert.ok(!soft.lines.some(({ text }) => text.includes("-"))); // the hyphen is the style sheet's
});

test("a heading of ordinary words has one size, however much longer one of them is", chrome, async () => {
  const headings = [
    "Two pictures", "Fresh bread", "Open source", "Our customers", "New recipes", "The bakery", "Ship faster", "My mistakes",
    "Hopla explained", "Say hello", "The administration", "Our transformation", "Our certifications", "The implementation",
    "Your qualifications", "Our sustainability", "Mehr Verantwortung", "Unsere Dienstleistungen", "Unser Qualitätsmanagement",
  ];
  const oneSize = (got, say) => {
    assert.deepEqual(wrongWith(got), [], say);
    assert.deepEqual([got.long, typeof got.parts[0].size], ["", "number"], say);
  };
  for (const words of headings) oneSize(await drawn(`# text: ${words}`, { on: "none" }), words);
  // Nor where the place is narrow: at 9:16, and beside a picture.
  for (const words of headings.slice(-6)) {
    oneSize(await drawn(`# cover: ${words}`, { shape: "9:16" }), `${words} at 9:16`);
    oneSize(await drawn(`# picture: ${words}\n![x](phone.png)`), `${words} beside a picture`);
  }
  // From 20 letters on a word is long, and a shorter one only where it keeps many others small.
  const longIn = async (words, kind = "text", more = "") => (await drawn(`# ${kind}: ${words}${more}`, { on: "none" })).long;
  assert.equal(await longIn("We talk about the internationalization of bread"), "internationalization");
  assert.equal(await longIn("We talk about the internationalizatio of bread"), "");
  const changed = "How we changed our transformation for good";
  assert.deepEqual([await longIn(changed), await longIn(changed, "picture", "\n![x](phone.png)")], ["", "transformation"]);
});

// Every width was the box around the words from the first to the last, and that of two Latin
// words in an Arabic line, which stand in the other order there, came out below none.
test("words that run against their line keep their room: they never leave the slide or lie on others", chrome, async () => {
  const against = [
    ["# تطبيق Hopla App الجديد", "ar"], ["# احصل على Hopla App for Bakers اليوم", "ar"],
    ["# text: خبز\nنخبز كل ليلة في Rye House Bakery على الميناء القديم من المدينة\nHopla App, Rye", "ar"],
    ["# הכירו את Hopla App החדשה", "he"], ["# The word السلام عليكم يا صديقي is a greeting", "en"],
  ];
  for (const [words, lang] of against) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      const got = await drawn(words, { lang, shape });
      assert.deepEqual(wrongWith(got), [], `${shape} ${words}`);
    }
  }
});

test("an emoji stays with the word before it", chrome, async () => {
  for (const words of ["Fresh bread 🍞", "Baked at night 👩🏽‍🍳", "We ship to Norway 🇳🇴", "Warm bread in the morning ❤️ every day"]) {
    const [large] = linesOf(await drawn(`# text: ${words}`, { on: "none" }), "large");
    assert.ok(large.every((line) => !/^\p{Extended_Pictographic}|^\p{Regional_Indicator}/u.test(line)), large.join(" / "));
  }
});

test("a command in small lines is no smaller than the smallest words, and has its room in the line", chrome, async () => {
  const line = "Run `npx loaf --rye --night` and wait for `the smell`, then `turn it`";
  const got = await drawn(`# list: What it does\n${`- ${line}, and then once more\n`.repeat(5)}`, { shape: "1:1", on: "none" });
  assert.deepEqual(wrongWith(got), []);
  const small = got.parts.filter(({ part }) => part === "item").map(({ size }) => size);
  assert.deepEqual([[...new Set(small)], [...new Set(got.commands)]], [[40], [40]]);
  const large = await drawn(`# text: ${line}`, { on: "none" });
  assert.ok(large.commands.every((size) => size > 40), String(large.commands));
});

// It got its size by its width at .92 of the line's, and was drawn at 40 px all the same.
test("a long command with a size of its own stays in its column, also where it is drawn at the smallest size", chrome, async () => {
  const command = "abcdefghij_klmnopqrs_tuvwxyzabc_defghijklmn_opqrstuv";
  let own = 0;
  for (const [shape, edge, from] of [["9:16", 1080 - 189, 29], ["4:5", 1000, 35], ["1:1", 1000, 35]]) {
    for (let letters = from; letters < from + 12; letters++) {
      const got = await drawn(`# text: Run \`${command.slice(0, letters)}\``, { shape, on: "none" });
      if (got.fault) continue; // wider than its place at 40 px
      const say = `${letters} letters at ${shape}`;
      assert.deepEqual(wrongWith(got), [], say);
      const line = got.lines.find(({ text }) => text.startsWith("abc"));
      assert.ok(line.right <= edge + 1, `${say} end at ${line.right}`);
      if (got.long) own++;
    }
  }
  assert.ok(own > 12, String(own));
});

// The feet of the lines stood evenly once, and a smaller word had more white above it than below.
test("lines stand evenly wherever a word with a size of its own stands: the first, in the middle, the last", chrome, async () => {
  const long = "Backwarenverkaufsstellen";
  const texts = {
    first: `${long} gibt es an jeder Ecke von jetzt an`,
    middle: `Alle Tage gibt es ${long} an jeder Ecke`,
    last: `Jetzt gibt es an jeder Ecke unsere ${long}`,
  };
  for (const [where, words] of Object.entries(texts)) {
    const got = await drawn(`# text: ${words}`, { lang: "de" });
    assert.deepEqual(wrongWith(got), [], where);
    assert.equal(got.long, long, where);
    const lines = drawnLines(got, "large");
    const at = lines.findIndex(({ text }) => text === long);
    assert.deepEqual([at === 0, at === lines.length - 1], [where === "first", where === "last"], where);
    const white = lines.slice(1).map((line, i) => line.base - 0.727 * line.size - lines[i].base);
    assert.ok(white.length > 1 && white.every((one) => one > 10), `${where}: ${white}`);
    for (const one of white) near(one, white[0], 3);
  }
});

test("a command stays whole up to 20 letters, in one-width letters, and a long word breaks at its own hyphen", chrome, async () => {
  const [lines] = linesOf(await drawn("# text: Then run `npx loaf --rye` and wait for the smell of it"), "large");
  assert.ok(lines.some((line) => line.includes("npx loaf --rye")), lines.join(" / "));
  const [parted] = linesOf(await drawn("# text: Sauerteig-Knusperbrote", { on: "none", lang: "de" }), "large");
  assert.deepEqual(parted, ["Sauerteig-", "Knusperbrote"]);
});

test("Arabic is mirrored: its words begin at the right, a picture and the logo stand at the left", chrome, async () => {
  const text = await drawn("# text: الخبز ينتظر\nيوم واحد للعجين\nوليلة واحدة", { lang: "ar", on: "makersmcp" });
  assert.deepEqual(wrongWith(text), []);
  for (const one of text.lines) near(one.right, 1000, 8);
  assert.ok(text.mark.left < 540);
  near(text.mark.left, 80);
  const table = await drawn("# picture: الخبز\n![x](tall.png)", { lang: "ar" });
  assert.deepEqual([table.plan, table.pictures[0].left], ["stand", 0]);
  const phone = await drawn("# picture: الخبز\n![x](phone.png)", { lang: "ar" });
  assert.deepEqual([phone.plan, phone.pictures[0].left], ["beside", 0]);
  assert.ok(phone.lines[0].left > phone.pictures[0].right);
  // What the place covers stays at the right, whatever the words' direction.
  const tall = await drawn("# text: الخبز ينتظر\nيوم واحد للعجين", { lang: "ar", shape: "9:16" });
  assert.deepEqual(wrongWith(tall), []);
  for (const one of tall.lines) near(one.right, 1080 - 189, 8);
  // A sign keeps its own direction and stands at the start.
  const signed = await drawn("# text: الخبز ينتظر\nيوم واحد للعجين", { lang: "ar", sign: "@hopla" });
  near(signed.sign.right, 1000);
});

test("Japanese breaks between its phrases, Chinese and Thai between words, no line begins with a sign that closes", chrome, async () => {
  const phrases = ["パンは、", "夜の", "うちに", "ゆっくり", "ふくらみます。"];
  const breaks = (parts, whole) => {
    const ends = new Set();
    let at = 0;
    for (const part of parts) ends.add((at += part.length));
    assert.equal(at, whole.length);
    return ends;
  };
  const held = async (words, ends, lang) => {
    const got = await drawn(`# text: ${words}\n${words}`, { lang, on: "none" });
    assert.deepEqual(wrongWith(got), [], words);
    for (const { lines } of got.parts) {
      let at = 0;
      for (const one of lines) assert.ok(ends.has((at += one.length)), `${lang}: ${lines.join(" / ")}`);
    }
    assert.ok(got.parts[0].lines.length > 1);
    return got;
  };
  const japanese = await held(phrases.join(""), breaks(phrases, phrases.join("")), "ja");
  // The signs fill their square, so they are drawn at .8 of the 296 px other letters may have.
  assert.ok([japanese.parts[0].size].flat().every((size) => size <= 296 * 0.8));
  const chinese = ["今天", "早上", "的", "面包", "，", "等", "了", "一", "整", "夜", "。"];
  const words = chinese.join("");
  const ends = breaks(chinese, words);
  ends.delete(words.indexOf("，"));
  ends.delete(words.indexOf("。"));
  ends.add(words.indexOf("一整") + 2).add(words.indexOf("一整夜") + 2);
  await held(words, ends, "zh-Hans");
});

test("words in scripts without spaces break where no language was given too, as one is asked for and not guessed", chrome, async () => {
  const got = await drawn("# text: 今天早上的面包等了一整夜才进烤箱\n面包店每天早上六点开门，晚上八点关门，星期天休息，节日也休息。", { lang: "", on: "none" });
  assert.deepEqual(wrongWith(got), []);
  assert.ok(got.parts.every(({ lines, size }) => lines.length > 1 && size >= 64), JSON.stringify(got.parts));
});

test("each unit is measured in the letters it is drawn in: a heavier, a struck and a larger word keep their room", chrome, async () => {
  const under = "and `npx loaf` says why, **every single day**, to whoever asks";
  const got = await drawn(`# text: Not **one** ~~3.90~~ but **0.80** a loaf\n${under}`);
  assert.deepEqual(wrongWith(got), []);
  const texts = got.parts.map(({ lines }) => lines.join(" "));
  assert.deepEqual(texts, ["Not one 3.90 but 0.80 a loaf", "and npx loaf says why, every single day, to whoever asks"]);
  // On the slide too, where each line is put together anew: one begins with its heavier word.
  const large = got.lines.filter(({ part }) => part === "large").map(({ text, heavy }) => [text, heavy]);
  assert.deepEqual([large[0], large.at(-1)], [["Not one", 400], ["0.80 a loaf", 700]]);
});
