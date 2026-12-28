"use strict";

// lib/fit.js in Chrome: the logo and the sign. Which file of a logo stands on a field is told
// without a page, in slides.test.js.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { BRANDS, brand, logo, open, close, drawn, wrongWith, words: some } = require("./look-helpers");
const { SCALE } = require(path.join(LIB, "look"));

const chrome = { skip: WITHOUT_CHROME };

// A logo of two colors that touch, which would be one flat shape in one ink.
function touching(name, [left, right]) {
  const halves = `<rect width="110" height="100" fill="${left}"/><rect x="100" width="100" height="100" fill="${right}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100">${halves}</svg>`;
  return { ...logo(name, [left, right]), bytes: Buffer.from(svg) };
}

const LOGOS = {
  long: brand("Long", "#ffffff", "#111111", "#1a6b45", [logo("long", ["#111111"], { wide: 1600 })]),
  round: brand("Round", "#ffffff", "#111111", "#1a6b45", [logo("round", ["#111111"], { wide: 100 })]),
  aired: brand("Aired", "#ffffff", "#111111", "#1a6b45", [logo("aired", ["#111111"], { wide: 300, empty: 1 })]),
  two: brand("Twofold", "#ffffff", "#111111", "#1a6b45", [logo("two", ["#111111", "#1a6b45"])]),
  joined: brand("Twofold", "#ffffff", "#111111", "#1a6b45", [touching("joined", ["#111111", "#1a6b45"])]),
  white: brand("Dune", "#ffffff", "#111111", null, [logo("white", ["#ffffff"])]),
  ringed: brand("Rye", "#ffffff", "#111111", null, [touching("ringed", ["#ffd400", "#111111"])]),
  touchingPale: brand("Rye", "#ffffff", "#111111", null, [touching("touchingPale", ["#ffd400", "#ffe14d"])]),
  // Signs alone: square, upright, and of two colors, with names of 3, 24 and 60 letters.
  bare: brand("Oda", "#ffffff", "#111111", "#1a6b45", [logo("bare", ["#111111"], { wide: 100, bare: true })]),
  society: brand("Saltmarsh Rowing Society", "#ffffff", "#111111", "#1a6b45", [logo("society", ["#1a6b45", "#111111"], { wide: 140, bare: true })]),
  upright: brand("Kite Loom", "#101c3c", "#ffffff", "#e2b04a", [logo("upright", ["#e2b04a"], { wide: 50, bare: true })]),
  ember: brand("Ember", "#ffffff", "#8a5a50", "#ff4a1c", [logo("ember", ["#2a1410"], { wide: 90, bare: true })]), // its color carries no small words
  longest: brand("The Honourable Society of Bread and Butter Bakers of Aberdeen", "#ffffff", "#111111", "#1a6b45", [
    logo("longest", ["#111111"], { wide: 100, bare: true }),
  ]),
  twoPale: brand("Dune", "#ffffff", "#111111", null, [logo("twoPale", ["#ffffff", "#f3f0ea"])]),
};
// Logos so many times as wide as they are high.
for (const ratio of [1.9, 2.1, 3, 4, 8, 12]) {
  const name = `ratio-${ratio}`;
  LOGOS[name] = brand("Orchard", "#ffffff", "#111111", "#1a6b45", [logo(name, ["#111111"], { wide: 100 * ratio })]);
}
test.before(() => {
  Object.assign(BRANDS, LOGOS); // so that their files are beside the page
  return WITHOUT_CHROME ? null : open();
});
test.after(close);

const near = (one, other, by = 1.5) => assert.ok(Math.abs(one - other) <= by, `${one} is not ${other}`);
const area = ({ left, top, right, bottom }) => (right - left) * (bottom - top);
const high = ({ top, bottom }) => bottom - top;
const LIST = "# list: What it needs\n- Flour\n- Water\n- Salt";
const COVER = "# cover: Bread that waits";

test("logos of every shape have the same area of ink, larger on cover and end, however much air their files have", chrome, async () => {
  for (const on of ["round", "ratio-1.9"]) near(area((await drawn(LIST, { on })).mark), 2900, 40);
  near(high((await drawn(LIST, { on: "round" })).mark), Math.sqrt(2900));
  const marks = {};
  for (const on of ["round", "aired", "hopla", "makersmcp"]) marks[on] = (await drawn(COVER, { on })).mark;
  for (const mark of Object.values(marks)) near(area(mark), 11500, 90);
  near(high(marks.aired), Math.sqrt(11500 / 3)); // by its ink, three times as wide as high, and not by its file
  // A very long one ends at a width.
  const { mark } = await drawn(COVER, { on: "long" });
  near(mark.right - mark.left, 520);
});

// The letters in a logo three times as wide as high were 10 px high beside words of 57.
test("a logo over twice as wide as high is at least 44 px high, one too wide for that is on cover and end alone", chrome, async () => {
  const sides = async (outline, ratio, options) => {
    const got = await drawn(outline, { on: `ratio-${ratio}`, ...options });
    assert.deepEqual(wrongWith(got), [], `${outline} ${ratio}`);
    return got.mark ? [Math.round(got.mark.right - got.mark.left), Math.round(high(got.mark))] : got.tooWide;
  };
  const kinds = [LIST, "# text: Bread is patience\nand a little salt", "# quote:\n> Bread is patience\nIlse", "# text: Bread is patience"];
  for (const outline of kinds) {
    for (const sign of [null, "@orchard"]) {
      const all = [];
      for (const ratio of [1.9, 2.1, 3, 8, 12]) all.push(await sides(outline, ratio, { sign }));
      assert.deepEqual(all, [[74, 39], [92, 44], [132, 44], [352, 44], true], outline);
    }
  }
  // On cover and end every one of them stands.
  for (const outline of [COVER, "# end: Come by\nhopla.example"]) {
    for (const ratio of [8, 12]) assert.deepEqual(await sides(outline, ratio), [Math.min(520, 44 * ratio), ratio === 8 ? 44 : 43]);
  }
  // Where a sign or a narrow column leaves it less than its 44 px of height, it goes and is not made smaller.
  assert.equal(await sides(LIST, 8, { sign: "youtube.com/@the.orchard.row.and.sons" }), false);
  assert.equal(await sides("# picture: Bread\n![x](phone.png)", 8), false);
  assert.deepEqual(await sides("# picture: Bread\n![x](phone.png)", 3), [132, 44]);
});

const QUESTIONS = "# list: Questions\n- Who reads it?\n- What happens at night?\n- What is wrong?\n- Who runs it?";

// A small logo right behind the last words was taken for an emoji of theirs.
const besideWords = ({ mark, lines, width }) => {
  const isLevel = ({ base, size }) => base > mark.top - 54 && base - size * 0.73 < mark.bottom;
  const level = lines.filter((line) => line.field === mark.field && line.part !== "name" && isLevel(line));
  return Math.min(width, ...level.map((line) => Math.max(mark.left - line.right, line.left - mark.right)));
};
test("the logo keeps 120 px from words beside it on every slide but cover and end, in every shape", chrome, async () => {
  const outlines = {
    short: ["# text: Slow is cheaper\nThe dough works while you sleep."],
    long: ["# text: Slow is cheaper\nThe dough works while you sleep, and nobody has to stand beside it."],
    list: [`${QUESTIONS}\n- Which older step can go in its place?`],
    compare: ["# compare: Then and now\n## Then\nOne long run for every change\n## Now\nOnly what somebody changed is built again"],
    strip: ["# quote:\n> Twenty seconds, square\nWhat you type, and nothing more"],
    arabic: ["# quote:\n> نخبز كل ليلة في الميناء القديم\nما تكتبه أنت في المساء ولا شيء أكثر", "ar"],
    arabicText: ["# text: الخبز كل ليلة\nنخبز كل ليلة في الميناء القديم من أجل المدينة كلها", "ar"],
  };
  const [near, gone] = [[], []];
  for (const [name, [outline, lang]] of Object.entries(outlines)) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const on of ["round", "ratio-3"]) {
        const got = await drawn(outline, { shape, on, lang });
        const say = `${name} ${shape} ${on}`;
        assert.deepEqual(wrongWith(got), [], say);
        if (!got.mark) gone.push(say);
        else if (besideWords(got) < 119) near.push(`${say}: ${besideWords(got)}`);
      }
    }
  }
  assert.deepEqual(near, []);
  assert.ok(gone.length > 0 && gone.length < 6, gone.join());
  // Below a short last line there is no need for anything to give way.
  assert.ok(!gone.some((say) => say.startsWith("short")), gone.join());
  // On a cover the lines may come nearer, and the logo stays.
  const cover = await drawn(`# cover: Bread that waits\n${some(16)}`, { on: "round" });
  assert.ok(cover.mark && besideWords(cover) < 119, `${besideWords(cover)}`);
});

// It stands at the foot of its field, beside the logo, and was reckoned to follow the items: the
// logo stood right behind its last word, or in it.
test("the logo keeps its distance from a line after the items of a list too, or goes", chrome, async () => {
  const items = ["Mix the flour", "Fold it twice, slowly", "Let it sleep", "Heat the oven", "Bake it dark"];
  const ends = { short: "It takes a night", long: "Bread takes a whole night, and nobody has to watch" };
  const all = { short: [], long: [] };
  for (const mark of [() => "-", (at) => `${at + 1}.`]) {
    for (const count of [2, 3, 5]) {
      const list = `# list: What we do\n${items.slice(0, count).map((item, at) => `${mark(at)} ${item}`).join("\n")}`;
      for (const [name, end] of Object.entries(ends)) {
        for (const shape of ["4:5", "1:1", "9:16"]) {
          for (const on of ["ratio-3", "ratio-4", "plain"]) { // the last has its name alone
            const got = await drawn(`${list}\n\n${end}`, { shape, on });
            const say = `${count} ${mark(0)} ${name} ${shape} ${on}`;
            assert.deepEqual(wrongWith(got), [], say);
            if (got.mark) assert.ok(besideWords(got) >= 119, `${say}: ${besideWords(got)}`);
            all[name].push(got.logo);
          }
        }
      }
    }
  }
  assert.ok(all.short.every(Boolean), "a short line leaves the logo its place");
  assert.ok(all.long.includes(false), "a long one does not");
});

test("the ink of the words keeps 24 px from the logo and the sign below them, the tail of an Arabic letter too", chrome, async () => {
  const items = ["نطويه مرتين", "الملح والصبر", "نخلط الدقيق", "نتركه ينام حتى الصباح", "ما نفعله حتى الصباح"];
  let least = 999;
  for (const count of [2, 3, 4, 5]) {
    const list = `# list: ما نفعله\n${items.slice(-count).map((item) => `- ${item}`).join("\n")}`;
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const sign of [null, "@hopla"]) {
        for (const on of ["hopla", "tidewell"]) {
          const got = await drawn(list, { shape, sign, on, lang: "ar" });
          assert.deepEqual(wrongWith(got), []);
          for (const below of [got.mark, got.sign].filter(Boolean)) {
            const over = got.lines.filter(({ part, left, right }) => part === "item" && left < below.right && right > below.left);
            for (const { bottom } of over) least = Math.min(least, below.top - bottom);
          }
        }
      }
    }
  }
  assert.ok(least >= 23, `${least} px`);
});

// Beside the line of a cover one of 12:1 was 28 px high, less than on the slides after it.
test("a logo is never lower on a cover with a line than on a text: a very wide one stands below the line", chrome, async () => {
  const lines = {
    en: ["Bread that waits", "and sells itself in the morning, when nobody has slept", "Bread is patience"],
    ar: ["نخبز كل ليلة", "نخبز كل ليلة في الميناء القديم من أجل المدينة كلها", "الخبز صبر"],
  };
  for (const [lang, [large, small, other]] of Object.entries(lines)) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const ratio of [3, 4, 8, 12]) {
        const say = `${lang} ${shape} ${ratio}`;
        const options = { on: `ratio-${ratio}`, shape, lang };
        const got = await drawn(`# cover: ${large}\n${small}`, options);
        assert.deepEqual(wrongWith(got), [], say);
        const text = await drawn(`# text: ${other}`, options);
        const least = text.mark ? high(text.mark) : 520 / ratio; // where it is too wide for a text it is as wide as it gets
        assert.ok(high(got.mark) >= least - 0.2, `${say}: ${high(got.mark)}`);
        const words = got.lines.filter(({ part }) => part === "line");
        const isBelow = words.every(({ base }) => base < got.mark.top - 53);
        assert.equal(isBelow, ratio >= 8, say);
        if (isBelow) assert.ok(words.every(({ bottom }) => bottom < got.mark.top - 23), say);
        assert.ok(isBelow || got.mark.right - got.mark.left <= 0.3 * 920 + 1, say);
        const far = lang === "ar" ? got.mark.left - 80 : got.width - (shape === "9:16" ? 189 : 80) - got.mark.right;
        near(far, 0);
      }
    }
  }
  // Many words leave the row its place.
  for (const shape of ["4:5", "1:1", "9:16"]) {
    for (const count of [14, 20, 26, 32, 38]) {
      const full = await drawn(`# cover: Bread\n${some(count)}`, { on: "ratio-12", shape });
      assert.deepEqual(wrongWith(full), [], `${shape} ${count}`);
      assert.ok(full.lines.every(({ part, base }) => part !== "line" || base < full.mark.top - 53), `${shape} ${count}`);
      near(full.mark.bottom, full.foot - 58);
    }
  }
});

test("what gives way for those 120 px: the distances of a list, the last line, then the logo, and never a size", chrome, async () => {
  const bareOf = (on) => ({ ...LOGOS[on], logo: null, name: "" }); // the same slide without any logo
  const sizes = ({ parts }) => parts.map(({ size }) => size);
  const linesOf = ({ parts }) => parts.map(({ lines }) => lines.length);
  // The strip under a quote keeps its words in one line until the logo comes too near.
  const quote = "# quote:\n> Twenty seconds, square\nWhat you type, and nothing more";
  const [free, broken] = [await drawn(quote, { on: bareOf("round") }), await drawn(quote, { on: "round" })];
  assert.deepEqual([linesOf(free)[1], linesOf(broken)[1]], [1, 2]);
  assert.deepEqual(broken.parts[0], free.parts[0]);
  assert.deepEqual([sizes(broken), broken.plan, broken.seam, broken.logo], [sizes(free), free.plan, free.seam, true]);
  // The items come closer together, with no line broken.
  const gapOf = ({ lines }) => {
    const items = lines.filter(({ part }) => part === "item");
    return items[1].base - items[0].base;
  };
  const closer = [];
  for (const count of [3, 4, 5, 6]) {
    const items = [...Array(count - 1).fill("- Rye and oat"), "- Bread from the old harbour"].join("\n");
    for (const shape of ["4:5", "1:1"]) {
      const list = `# list: Bread\n${items}`;
      const loose = await drawn(list, { shape, on: bareOf("round") });
      const near = await drawn(list, { shape, on: "round" });
      if (near.logo && gapOf(near) < gapOf(loose) - 5) closer.push([linesOf(near), linesOf(loose)]);
    }
  }
  assert.ok(closer.length > 0);
  for (const [near, loose] of closer) assert.deepEqual(near, loose);
  // The last text gets one line more and no second one, though in four lines these words would clear the logo.
  for (const shape of ["4:5", "1:1"]) {
    const who = "# quote:\n> Bread is patience\nThe dough works while you sleep and nobody has to stand";
    const [never, went] = [await drawn(who, { shape, on: bareOf("ratio-8") }), await drawn(who, { shape, on: "ratio-8" })];
    assert.deepEqual([linesOf(never)[1], never.logo, went.logo], [2, false, false]);
    assert.deepEqual([went.parts, went.seam], [never.parts, never.seam]);
  }
  // Where neither helps the logo goes, and the slide is the one it is without any.
  const full = `${QUESTIONS}\n- Is it slow?\n- Who?\n- Which older step can go in its place?`;
  const [without, left] = [await drawn(full, { shape: "1:1", on: bareOf("round") }), await drawn(full, { shape: "1:1", on: "round" })];
  assert.deepEqual([left.logo, left.unseen, left.tooWide], [false, "", false]);
  assert.deepEqual([left.parts, left.seam], [without.parts, without.seam]);
});

test("the logo stands at the end of the field's foot, and alone in the strip of a cover or an end at the start", chrome, async () => {
  const list = await drawn(LIST);
  near(list.mark.right, 1000);
  near(list.mark.bottom, 1350 - 80);
  const cover = await drawn(COVER);
  near(cover.mark.left, 80);
  const lined = await drawn("# cover: Bread that waits\nOne day for the dough");
  near(lined.mark.right, 1000);
  assert.ok(lined.mark.right - lined.mark.left <= 0.3 * 920 + 1);
});

test("a logo that is not seen on a field stands there in its ink, one of several colors only if each part has one", chrome, async () => {
  const quote = "# quote:\n> Bread is patience and a little salt\nIlse Brandt";
  const own = await drawn(quote, { on: "hopla" });
  assert.deepEqual([own.mark.kind, wrongWith(own)], ["ink", []]);
  const two = await drawn(quote, { on: "two" }); // its green is gone on the green, and each part has one color
  assert.equal(two.mark.kind, "ink");
  assert.equal(two.unseen, "");
  // Where they touch the name stands there, and beside a sign nothing. Either way it is told that
  // the colors are the reason, and not the room.
  const named = await drawn(quote, { on: "joined" });
  assert.deepEqual([named.mark.kind, named.lines.find(({ part }) => part === "name").text], ["name", "Twofold"]);
  assert.deepEqual([named.logo, named.unseen], [true, "all"]);
  const signed = await drawn(quote, { on: "joined", sign: "@twofold" });
  assert.deepEqual([signed.mark, signed.logo, signed.signs, signed.unseen], [null, false, 1, "all"]);
});

// A brand's own logo is trusted on its page, where its site shows it; one a person gave was made
// for whatever page they had in mind, and a white one was drawn white on white.
test("a white logo given by hand is seen on a white and on a cream page, a colored one stays as it is", chrome, async () => {
  const kinds = [
    "# text: Bread is patience\nand a little salt", "# list: It needs\n- Flour\n- Water",
    "# quote:\n> It needs a night\nIlse", "# cover: Bread",
  ];
  const by = (one, ground) => ({ ...BRANDS.plain, ground, logo: { files: [one] }, logoFile: "source/logo.svg" });
  const within = ({ top, bottom, left, right }, { mark }) =>
    mark.top >= top && mark.bottom <= bottom && mark.left >= left && mark.right <= right;
  // How this logo stands on each slide whose logo is on the page's own color.
  const standing = async (one, ground) => {
    const found = [];
    for (const kind of kinds) {
      const got = await drawn(kind, { on: by(one.logo.files[0], ground) });
      assert.deepEqual(wrongWith(got), [], kind);
      if (got.fields.find((field) => within(field, got)).color === ground) found.push(got.mark.kind);
    }
    assert.ok(found.length > 1, `${found.length} logos stood on ${ground}`);
    return [...new Set(found)];
  };
  for (const ground of ["#ffffff", "#f6f5f1"]) {
    assert.deepEqual(await standing(LOGOS.white, ground), ["ink"]);
    assert.deepEqual(await standing(LOGOS.twoPale, ground), ["ink"]);
    assert.deepEqual(await standing(BRANDS.tidewell, ground), ["own"]);
  }
});

// It went from the slide once, for one pale part, and the answer said that the words needed its place.
test("a logo of many colors given by hand stays in them where one part is seen well, and goes where none is", chrome, async () => {
  const by = (name) => ({ ...LOGOS[name], logoFile: "source/logo.svg" });
  for (const outline of [COVER, LIST, "# end: Come by\nhopla.example"]) {
    for (const sign of [null, "@hopla"]) {
      const kept = await drawn(outline, { on: by("ringed"), sign });
      assert.deepEqual([wrongWith(kept), kept.mark.kind, kept.unseen], [[], "own", "some"], outline);
      const gone = await drawn(outline, { on: { ...by("touchingPale"), name: "" }, sign });
      assert.deepEqual([gone.mark, gone.logo, gone.unseen], [null, false, "all"], outline);
      // The strip that was there for the logo alone goes with it.
      if (outline === COVER) assert.deepEqual([gone.plan, gone.fields.length], sign ? ["", 2] : ["one", 1]);
    }
  }
  // Such a slide is one field from the start, with words as large as on any other of one field.
  for (const kind of ["cover", "end"]) {
    const one = await drawn(`# ${kind}: Rye`, { on: { ...by("touchingPale"), name: "" } });
    const never = await drawn(`# ${kind}: Rye`, { on: { ...by("touchingPale"), logo: null, name: "" } });
    assert.deepEqual([one.parts, one.parts[0].size], [never.parts, 421], kind);
  }
  // As large as any other, by its ink.
  const { mark } = await drawn(LIST, { on: by("ringed") });
  near(area(mark), 2900, 40);
  const seen = await drawn("# text: Bread is patience\nand a little salt", { on: by("joined") });
  assert.equal(seen.unseen, seen.mark.kind === "own" ? "" : "all");
});

test("the logo keeps clear of the words and leaves where they need its place, but not from cover and end", chrome, async () => {
  const words = "The dough works while you sleep and nobody has to stand beside it until the morning comes";
  let [stood, left] = [0, 0];
  for (const lines of [1, 2, 3, 4]) {
    for (const shape of ["4:5", "1:1"]) {
      const got = await drawn(`# text: Slow is cheaper\n${Array(lines).fill(words).join("\n\n")}`, { shape, on: "ratio-3" });
      assert.deepEqual(wrongWith(got), []);
      if (!got.mark) {
        left++;
        continue;
      }
      stood++;
      for (const line of got.lines.filter(({ field }) => field === got.mark.field)) {
        assert.ok(line.bottom <= got.mark.top - 40 || line.right <= got.mark.left - 119, `${line.text}: ${line.bottom} ${got.mark.top}`);
      }
    }
  }
  assert.ok(stood && left, `${stood} with it and ${left} without`);
  for (const shape of ["4:5", "1:1"]) {
    const got = await drawn(`# end: ${some(20)}\n${some(20)}\nhopla.example/bread`, { shape });
    assert.deepEqual([wrongWith(got), got.logo], [[], true]);
  }
  for (const kind of ["cover", "end"]) {
    for (const sign of [null, "@a.very.long.handle.of.a.small.bakery"]) {
      const got = await drawn(`# ${kind}: Bread that waits for you all night long\n${words}`, { on: "long", sign });
      assert.deepEqual(wrongWith(got), [], `${kind} ${sign}`);
      assert.ok(got.mark);
    }
  }
});

test("the sign stands on every kind of slide in every shape, heavier, at the start of the foot, below the words", chrome, async () => {
  const kinds = [
    COVER, "# text: Bread\nEvery day", "# text: Bread", LIST, "# number: 42 loaves\nbefore six", "# quote:\n> Warm\nIlse",
    "# picture: Bread\n![x](wide.png)", "# picture: Bread\n![x](phone.png)", "# picture:\n![x](cut-out.png)",
    "# compare: Bread\n## Then\ncold\n## Now\nwarm", "# compare:\n## Then\n![x](wide.png)\n## Now\n![x](wide.png)", "# end: Come by",
  ];
  for (const outline of kinds) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const on of ["hopla", "mud"]) {
        const got = await drawn(outline, { shape, on, sign: "@hopla.bread" });
        assert.deepEqual(wrongWith(got), [], `${outline}, ${shape}, ${on}`);
        assert.ok(got.sign && got.lines.find(({ part }) => part === "sign").heavy === 700);
        assert.equal(got.parts.filter(({ part }) => part === "sign").length, 1);
        const words = got.lines.filter(({ part, field }) => !["sign", "name"].includes(part) && field === got.sign.field);
        // 54 px from the line the words stand on to the height of the sign's or the logo's top.
        for (const line of words) assert.ok(got.sign.top - line.base >= 34, `${outline}, ${shape}: ${got.sign.top - line.base}`);
      }
    }
  }
});

test("a name that is too long for its row gets smaller and then lines on cover and end, and is left off elsewhere", chrome, async () => {
  const longest = "The Honourable Society of Bread and Butter Bakers";
  const named = (outline, name, shape) => drawn(outline, { on: brand(name, "#ffffff", "#101c3c", "#14224a"), shape });
  const sizes = (got) => got.lines.filter(({ part }) => part === "name").map(({ size }) => Math.round(size));
  for (const shape of ["4:5", "9:16"]) {
    for (const [name, outline, least, most] of [
      ["Bread and Butter", "# cover: Bread", 64, 1], ["Harbour and Sons of Aberdeen", "# cover: Bread", 55, 1],
      [longest, "# cover: Bread", 40, 2],
      [longest, "# end: Bread\nhopla.example", 40, 2], ["Harbour and Sons of Aberdeen", "# cover: Bread\nFlour, water, salt", 40, 3],
      ["Bread and Butter", LIST, 40, 1], [longest, LIST, 0, 0],
    ]) {
      const got = await named(outline, name, shape);
      const all = sizes(got);
      assert.deepEqual(wrongWith(got), [], `${name} ${shape} ${outline}`);
      assert.ok(all.length === most && all.every((size) => size >= least && size <= 64), `${name} ${shape} ${outline}: ${all}`);
    }
  }
  const upright = await drawn("# picture: The order, on your phone\none line\n![x](phone.png)", { on: "plain", shape: "9:16" });
  assert.deepEqual([upright.plan, upright.mark.kind, wrongWith(upright)], ["stand", "name", []]);
});

test("the longer a sign gets, the more gives way: its size, the logo's size, then the logo stands above it or goes", chrome, async () => {
  const stages = async (outline) => {
    const seen = [];
    for (let letters = 6; letters <= 40; letters++) {
      const got = await drawn(outline, { sign: `@${"nomad.".repeat(7).slice(0, letters - 1)}` });
      assert.deepEqual(wrongWith(got), [], `${letters} letters`);
      const { size } = got.parts.find(({ part }) => part === "sign");
      const { mark, sign } = got;
      if (mark && mark.top < sign.bottom && mark.bottom > sign.top) assert.ok(mark.left - sign.right >= 49, `${letters} letters`);
      const full = outline === COVER ? 180 : 90;
      const stage = !mark ? "gone" : mark.bottom <= sign.top ? "above" : mark.right - mark.left < full ? "smaller" : "beside";
      const say = `${size} ${stage}`;
      if (seen.at(-1) !== say) seen.push(say);
    }
    return seen;
  };
  assert.deepEqual(await stages(COVER), ["40 beside", "33 beside", "33 smaller", "33 above"]);
  const order = ["33 beside", "33 smaller", "33 gone"];
  const list = await stages(LIST);
  assert.deepEqual([list[0], list, list.at(-1)], [order[0], order.filter((stage) => list.includes(stage)), order[2]]);
  const wide = await drawn(LIST, { sign: "instagram.com/the.long.bakery.of.ilse.bo", on: "long" });
  assert.deepEqual([wide.mark, wide.logo, wrongWith(wide)], [null, false, []]);
});

// ─── the name beside a sign ───────────────────────────────────────────────

const KINDS = [
  COVER, "# cover: Bread that waits\nand sells itself in the morning", "# end: Come by", "# end: Come by\nhopla.example", LIST,
  "# text: Bread is patience\nand a little salt", "# number: 42 loaves\nbefore six", "# quote:\n> Bread is patience\nIlse",
  "# picture: Bread\n![x](wide.png)", "# picture: Bread\n![x](phone.png)", "# compare: Bread\n## Then\ncold\n## Now\nwarm",
];
const isOpening = (outline) => /^# (?:cover|end):/.test(outline);
const middleOf = ({ top, bottom }) => (top + bottom) / 2;
const nameOf = ({ lines }) => lines.find(({ part }) => part === "name");

// Many sites draw their logo as a small sign and set the name beside it as text, so the file has the
// sign alone, and the brand's name stood nowhere.
test("a sign alone has the brand's name behind it on cover, end and card, as one thing, in either direction", chrome, async () => {
  for (const [on, name] of [["bare", "Oda"], ["society", "Saltmarsh Rowing Society"], ["upright", "Kite Loom"], ["ember", "Ember"]]) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const outline of KINDS) {
        const got = await drawn(outline, { on, shape, card: !isOpening(outline) });
        const say = `${on} ${shape} ${outline}`;
        assert.deepEqual(wrongWith(got), [], say);
        if (isOpening(outline) && !outline.includes("\n")) assert.ok(got.mark?.name, say);
        if (!got.mark?.name) continue; // words can need the place
        const { picture, name: letters } = got.mark;
        const line = nameOf(got);
        assert.deepEqual([line.text, line.heavy], [name, 700], say);
        near(middleOf(picture), middleOf(letters), 0.6);
        near(letters.left - picture.right, high(picture) / 3, 0.6);
        assert.ok(SCALE.some((size) => Math.abs(size - line.size) < 0.01) && line.size >= 40, `${say}: ${line.size}`);
        const share = line.size / high(picture);
        assert.ok(share > 0.6 && share < 0.76, `${say}: ${line.size} px beside a sign of ${high(picture)}`);
      }
    }
  }
  const right = await drawn("# cover: نخبز كل ليلة", { on: "bare", lang: "ar" });
  assert.deepEqual(wrongWith(right), []);
  near(right.mark.picture.right, 1000);
  near(right.mark.picture.left - right.mark.name.right, high(right.mark.picture) / 3, 0.6);
});

test("the sign is alone on the slides between, beside a sign of the call, and in a logo given by hand", chrome, async () => {
  const unnamed = { ...LOGOS.bare, name: "" };
  const byHand = { ...LOGOS.bare, logoFile: "source/logo.svg" };
  for (const outline of KINDS) {
    const all = [[{ on: byHand, card: true }, { on: { ...unnamed, logoFile: "source/logo.svg" }, card: true }]];
    all.push([{ on: "bare", sign: "@oda", card: true }, { on: unnamed, sign: "@oda", card: true }]);
    if (!isOpening(outline)) all.push([{ on: "bare" }, { on: unnamed }]);
    for (const [asked, never] of all) {
      const [got, without] = [await drawn(outline, asked), await drawn(outline, never)];
      assert.deepEqual([wrongWith(got), got.mark, got.parts, got.seam], [[], without.mark, without.parts, without.seam], outline);
    }
  }
});

test("a name beside the sign costs no word its size, and has the place a short line of a cover leaves", chrome, async () => {
  const covers = ["Put the sensor on the floor\nA four minute read for anyone with a cellar", "Letters by boat\nin May"].map((words) => `# cover: ${words}`);
  const slides = [...covers, "# end: Come by\nshop.example", ...KINDS.filter((outline) => !isOpening(outline))];
  const wide = [];
  for (const on of ["bare", "upright", "ember", "society"]) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const outline of slides) {
        const got = await drawn(outline, { on, shape, card: true });
        const without = await drawn(outline, { on: { ...LOGOS[on], name: "" }, shape, card: true });
        const sizes = ({ parts }) => parts.filter(({ part }) => part !== "name").map(({ size }) => size);
        sizes(got).forEach((size, at) => assert.ok(size >= sizes(without)[at], `${on} ${shape} ${outline}: ${sizes(got)} for ${sizes(without)}`));
        if (outline === covers[1]) wide.push(Boolean(got.mark?.name));
      }
    }
  }
  assert.deepEqual(wide.slice(0, 9), Array(9).fill(true), JSON.stringify(wide));
});

test("where the name has no place the sign stands alone, and the slide is as it is without the name", chrome, async () => {
  const kept = { true: 0, false: 0 };
  const full = `# end: ${some(20)}\n${some(20)}\nhopla.example/bread`;
  const lists = [2, 4, 5].map((count) => `# list: Bread\n${Array(count).fill("- Every loaf has a night to itself").join("\n")}\n\nand a little salt`);
  for (const [on, outlines] of [["longest", KINDS], ["society", [full, ...lists]], ["bare", [full, ...lists]]]) {
    for (const shape of ["4:5", "1:1", "9:16"]) {
      for (const outline of outlines) {
        const got = await drawn(outline, { on, shape, card: true });
        const say = `${on} ${shape} ${outline}`;
        assert.deepEqual(wrongWith(got), [], say);
        kept[Boolean(got.mark?.name)]++;
        if (got.mark?.name) continue;
        const without = await drawn(outline, { on: { ...LOGOS[on], name: "" }, shape, card: true });
        assert.deepEqual([got.mark, got.parts, got.seam, got.plan], [without.mark, without.parts, without.seam, without.plan], say);
      }
    }
  }
  assert.ok(kept.true > 5 && kept.false > 20, JSON.stringify(kept));
});
