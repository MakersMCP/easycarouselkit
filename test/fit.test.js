"use strict";

// lib/fit.js with lib/slides.js, in Chrome: where the seam stands, what stands on it, how
// large it is. Words and scripts are in fit-words.test.js, the logo and the sign in
// fit-mark.test.js, words that do not fit in fit-fault.test.js.

const assert = require("node:assert/strict");
const test = require("node:test");
const { WITHOUT_CHROME } = require("./helpers");
const { open, close, drawn, wrongWith } = require("./look-helpers");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const near = (one, other, by = 1.5) => assert.ok(Math.abs(one - other) <= by, `${one} is not ${other}`);
const line = (got, part, at = 0) => got.lines.filter((one) => one.part === part).at(at);
const above = (got) => got.fields.find(({ cls }) => /\bup\b|\bframe\b/.test(cls));
const below = (got) => got.fields.find(({ cls }) => /\blow\b/.test(cls));

// One slide of each kind as the table of design 6 has them: the heights its seam may have at
// 4:5, in steps of 90 px from the foot, or from the top for a list and a comparison.
const KINDS = {
  "cover, a line": ["# cover: Bread that waits\nOne day for the dough", [3, 4]],
  "cover, a line and a sign": ["# cover: Bread that waits\nOne day for the dough", [4, 4.5, 5, 5.5], { sign: "@hopla" }],
  "text": ["# text: Slow is cheaper\nThe dough works while you sleep.\nNobody has to stand beside it.", [4, 5, 6, 7, 8, 9, 10]],
  "text, one line": ["# text: Time does the work", [2]],
  "list": ["# list: What it needs\n- Flour\n- Water\n- Salt\n- A night", [3.5, 4, 4.5, 5, 5.5, 6, 6.5].map((steps) => 15 - steps)],
  "number": ["# number: 18 hours\nfrom the bowl to the oven", [6, 7, 8, 9, 10]],
  "quote": ["# quote:\n> The dough is ready when it says so, and it says so by its smell.\nIlse Brandt, baker", [3, 4]],
  "quote, a sign": [
    "# quote:\n> The dough is ready when it says so, and it says so by its smell.\nIlse Brandt, baker", [3.5, 4, 4.5], { sign: "@hopla" },
  ],
  "quote, no name": ["# quote:\n> The dough is ready when it says so.", [2]],
  "comparison": ["# compare: One loaf\n## Bought\n3.90\n## Baked\n0.80", [6, 6.5, 7, 7.5, 8, 8.5]],
  "end": ["# end: Try one night\nhopla.example/bread", [5, 6, 7]],
  "end, one line": ["# end: Good night", [3]],
};

test("the seam of each kind stands where the table has it, and divides the slide into two flat fields", chrome, async () => {
  for (const [name, [outline, steps, more]] of Object.entries(KINDS)) {
    for (const [shape, height, foot] of [["4:5", 1350, 0], ["9:16", 1920, 422]]) {
      const got = await drawn(outline, { shape, ...more });
      const say = `${name}, ${shape}`;
      assert.deepEqual(wrongWith(got), [], say);
      // Counted from the foot of what is seen: a list is the same from the top at every height, a
      // comparison is divided in the middle.
      const high = height - foot;
      const from = { list: 15 * 90, comparison: high / 2 + 7.5 * 90 }[name] || high;
      const seams = steps.map((v) => from - v * 90);
      assert.ok(seams.some((seam) => Math.abs(seam - got.seam) < 1), `${say}: ${got.seam} is none of ${seams}`);
      const [upper, lower] = [above(got), below(got)];
      assert.deepEqual([upper.left, upper.top, upper.right, lower.left, lower.right, lower.bottom], [0, 0, 1080, 0, 1080, height], say);
      near(upper.bottom, got.seam);
      near(lower.top, got.seam);
      assert.notEqual(upper.color, lower.color, say);
    }
  }
});

test("large words stand on the seam and small ones hang from it, both 80 px away, at one edge", chrome, async () => {
  const got = await drawn("# text: Time works\nEvery hour\nfor you");
  near(line(got, "large", -1).base, got.seam - 80);
  near(line(got, "line").top, got.seam + 80, 2);
  for (const { part, left } of got.lines) {
    if (part !== "name") near(left, 80, part === "large" ? 2 : 6); // small ones begin with their box and not with its ink
  }
  // Letters that hang from the last line keep 40 px to the seam, however large they are.
  const tail = await drawn("# text: Happy\nEvery hour", { on: "none" });
  assert.ok(line(tail, "large").size > 200);
  near(tail.seam - line(tail, "large").bottom, 40, 4); // a canvas tells the reach of letters in whole pixels
});

test("a figure grows out of the seam in the color of the field below, where all its signs stand on the line", chrome, async () => {
  const figureOf = async (outline) => {
    const got = await drawn(outline, { on: "makersmcp" });
    assert.deepEqual(wrongWith(got), [], outline);
    const figure = line(got, "figure");
    assert.equal(figure.color, below(got).color, outline);
    return { figure, off: got.seam - figure.base };
  };
  const grown = await figureOf("# number: 42 loaves\nbefore six in the morning");
  near(grown.off, 0);
  assert.ok(grown.figure.size >= 296);
  // A comma would be cut off by the seam, a letter is a word and stands as words do, and a
  // small figure would look like a mistake there.
  const others = ["1,5 kg\nof flour", "90 min\nin the oven", "3k\nloaves a week", "1 290 000 loaves\nso far"];
  for (const outline of others.map((words) => `# number: ${words}`)) {
    const { figure, off } = await figureOf(outline);
    if (/90/.test(figure.text) && figure.size >= 296) near(off, 0);
    else assert.ok(off >= 75, `${outline}: ${off}`);
  }
});

test("the two heads of a comparison have one size, the largest of the slide, and what is under them another one", chrome, async () => {
  for (const [shape, first, second] of [["4:5", "Bought", "Baked"], ["1:1", "Before the change", "After"], ["9:16", "Then", "Now"]]) {
    const [before, after] = ["- two long evenings\n- nobody knew why", "- ten minutes\n- the log says why"];
    const got = await drawn(`# compare: The same week\n## ${first}\n${before}\n## ${second}\n${after}`, { shape });
    assert.deepEqual(wrongWith(got), [], shape);
    const sizeOf = (part) => [...new Set(got.lines.filter((one) => one.part === part).map(({ size }) => size))];
    const [head, item, large] = [sizeOf("head"), sizeOf("item"), sizeOf("large")];
    assert.deepEqual([head.length, item.length, large.length], [1, 1, 1], shape);
    assert.ok(item[0] <= head[0] * 0.6 && large[0] <= head[0] * 0.7, `${shape}: ${head} ${large} ${item}`);
    const items = got.lines.filter(({ part }) => part === "item");
    const steps = [0, 2].map((at) => items[at + 1].base - items[at].base);
    if (items.length === 4) near(...steps);
  }
});

test("a comparison whose heads would be small stands side by side, below a field of its title", chrome, async () => {
  const lines = [
    "- the first of them waited for the others", "- nobody could say for whom it waited", "- by noon two had left again",
    "- the rest came back on the next day",
  ].join("\n");
  const got = await drawn(`# compare: One morning\n## Then\n${lines}\n## Now\n${lines}`, { shape: "1:1" });
  assert.deepEqual(wrongWith(got), []);
  assert.equal(got.plan, "columns");
  const heads = got.lines.filter(({ part }) => part === "head");
  near(heads[0].base, heads[1].base);
  assert.ok(heads[1].left > 540 && heads[0].left < 540);
  assert.ok(line(got, "large").bottom < got.seam && got.fields.find(({ cls }) => /head/.test(cls)).right === 1080);
  // One above the other would hold these too, in smaller letters where the slide is low.
  const [before, after] = ["- one long run\n- a loud call\n- an old script", "- a short run\n- a quiet call\n- forty lines"];
  const short = `# compare: What we stopped doing\n## Before\n${before}\n## After\n${after}`;
  assert.equal((await drawn(short, { on: "none", shape: "4:5" })).plan, "two");
  assert.equal((await drawn(short, { on: "none", shape: "1:1" })).plan, "columns");
});

test("words begin below 126 px, and the more small ones there are, the higher the seam", chrome, async () => {
  const words = "The dough works while you sleep, and nobody has to stand beside it.";
  const seams = [];
  for (const count of [1, 4]) {
    const got = await drawn(`# text: Slow is cheaper\n${Array(count).fill(words).join("\n\n")}`);
    assert.deepEqual(wrongWith(got), []);
    assert.ok(line(got, "large").top >= 120);
    seams.push(got.seam);
  }
  assert.ok(seams[1] < seams[0], String(seams));
});

test("words without a large line are the large ones themselves, equal, and as large as few words can be", chrome, async () => {
  const got = await drawn("# text:\nFlour\nWater\nSalt", { on: "none" });
  assert.deepEqual(got.lines.map(({ size, heavy }) => [size, heavy]), Array(3).fill([146, 700]));
  near(got.lines[1].base - got.lines[0].base, got.lines[2].base - got.lines[1].base);
});

// An Arabic word and an emoji of 421 px hung 32 px into what TikTok's buttons cover.
test("the lowest ink of a slide that is one field stays 40 px above the edge that is seen, in every shape", chrome, async () => {
  const words = [["من", "ar"], ["نخبز", "ar"], ["ليلة ليلة", "ar"], ["\u{1f35e}", "en"], ["yoga", "en"]];
  for (const kind of ["text", "cover", "quote"]) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const [word, lang] of words) {
        const got = await drawn(kind === "quote" ? `# quote:\n> ${word}` : `# ${kind}: ${word}`, { lang, shape, on: "none" });
        const say = `${kind} ${shape} ${word}`;
        assert.deepEqual([wrongWith(got), got.plan], [[], "one"], say);
        // The helper's lowest ink is a font's own word for a line; a letter reaches 5 px less far.
        const below = got.foot - Math.max(...got.lines.map(({ bottom }) => bottom));
        assert.ok(below >= 34, `${say}: ${below}`);
      }
    }
  }
});

test("pictures stand where their shape puts them, whole, and at an edge of the slide", chrome, async () => {
  const pictured = async (name, more = "", options) => {
    const got = await drawn(`# picture: The loaf\nafter one night\n![x](${name}${more})`, options);
    assert.deepEqual(wrongWith(got), [], name);
    return got;
  };
  const wide = await pictured("wide.png");
  assert.deepEqual([wide.pictures[0].left, wide.pictures[0].top, wide.pictures[0].right, wide.pictures[0].whole], [0, 0, 1080, true]);
  near(wide.pictures[0].bottom, wide.seam);
  // Upright and slim: in full height at the right, the words beside it.
  const phone = await pictured("phone.png");
  assert.equal(phone.plan, "beside");
  assert.deepEqual([phone.pictures[0].top, phone.pictures[0].right, phone.pictures[0].bottom], [0, 1080, 1350]);
  assert.ok(line(phone, "large").right < phone.pictures[0].left);
  near(line(phone, "large").top, 135, 3);
  // Less slim: on the foot at the right, below its words.
  const tall = await pictured("tall.png");
  assert.deepEqual([tall.plan, tall.pictures[0].right, tall.pictures[0].bottom], ["stand", 1080, 1350]);
  assert.ok(line(tall, "line").bottom < tall.pictures[0].top);
  // With "fill" it is cut, to half the slide at the least.
  const cut = await pictured("tall.png", ' "fill"');
  assert.ok(!cut.pictures[0].whole && cut.pictures[0].right === 1080 && cut.pictures[0].bottom >= 675);
  // A small one is drawn at twice its size at the most, on the seam at the edge of the words.
  const little = await pictured("little.png");
  const { left, right, bottom } = little.pictures[0];
  near(left, 80);
  near(bottom, little.seam);
  assert.ok(right - left <= 601);
});

test("without words a picture has the slide to itself, and gives up a strip at its foot for the sign alone", chrome, async () => {
  const alone = await drawn("# picture:\n![x](tall.png)");
  assert.deepEqual([alone.fields.length, alone.pictures[0].bottom, alone.pictures[0].whole], [1, 1350, true]);
  const signed = await drawn("# picture:\n![x](tall.png)", { sign: "@hopla" });
  assert.deepEqual(wrongWith(signed), []);
  near(signed.pictures[0].bottom, 1350 - 135);
  assert.ok(signed.sign.top > signed.pictures[0].bottom);
});

test("two pictures are compared as large as each other: upright ones side by side, others below each other", chrome, async () => {
  const high = ({ top, bottom }) => bottom - top;
  for (const shape of ["4:5", "9:16"]) {
    const pair = await drawn("# compare: One night\n## Then\n![x](phone.png)\n## Now\nwith salt\n![x](phone.png)", { shape });
    assert.deepEqual(wrongWith(pair), [], shape);
    const [one, other] = pair.pictures;
    near(high(one), high(other));
    near(one.bottom, other.bottom);
    assert.ok(one.right < other.left && one.whole && other.whole);
  }
  const three = await drawn("# compare: One night\n## Then\n![x](wide.png)\n## Now\n![x](page.png)");
  assert.deepEqual(wrongWith(three), []);
  assert.deepEqual([three.fields.length, three.pictures.every(({ right, whole }) => right === 1080 && whole)], [3, true]);
  near(high(three.fields[1]), high(three.fields[2]));
});
