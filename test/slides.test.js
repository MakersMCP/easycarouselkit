"use strict";

// lib/slides.js: which fields a kind of slide has, what may stand in them and how large, as
// the HTML says it to lib/fit.js. How it comes out in Chrome is in the fit-*.test.js files.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB } = require("./helpers");
const { turned, fieldsOf } = require(path.join(LIB, "look"));
const { luminance } = require(path.join(LIB, "color"));
const { slide, css } = require(path.join(LIB, "slides"));
const { BRANDS, PICTURES, SHAPES, brand, logo, slidesOf } = require("./look-helpers");
const { DECKS } = require("./look-decks");

// A slide as HTML, taken apart: its fields with their colors in the order they stand, its plans,
// the bounds of its texts by their part.
const inHand = (name) => PICTURES[name] || null;
function made(outline, { on = "hopla", shape = "4:5", sign = null, theme = null, picture = inHand, lang = "en" } = {}) {
  const own = typeof on === "string" ? BRANDS[on] : on;
  const [width, height] = SHAPES[shape];
  const { html, notes } = slide(slidesOf(outline)[0], turned({ ...own, theme }), { shape, width, height, sign, lang, dir: "ltr" }, picture);
  const plain = (text) => JSON.parse(text.replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&amp;/g, "&"));
  const colored = html.matchAll(/<div class="(?:field|frame) ?([^"]*)" style="--field:(#\w{6});--ink:(#\w{6})/g);
  const fields = [...colored].map(([, cls, color, ink]) => ({ cls: cls.trim(), color, ink }));
  const bounds = [...html.matchAll(/data-fit="([^"]*)"/g)].map(([, text]) => plain(text));
  const plans = plain(/data-plans="([^"]*)"/.exec(html)[1]);
  return { html, notes, fields, bounds, plans, of: (role) => bounds.find((one) => one.role === role) };
}
const colors = (outline, options) => made(outline, options).fields.map(({ color }) => color);

const [C, K, G] = ["#ff4a1c", "#1b1210", "#fff9f5"]; // Hopla's

test("the kind of a slide shows in its fields: the brand's color above or below the seam, the ink for what was said", () => {
  assert.deepEqual(colors("# cover: Bread\nEvery day"), [C, G]);
  assert.deepEqual(colors("# text: Bread\nEvery day"), [G, C]);
  assert.deepEqual(colors("# list: Bread\n- Rye\n- Oat"), [C, G]);
  assert.deepEqual(colors("# number: 42 loaves\nbefore six in the morning"), [C, K]);
  assert.deepEqual(colors("# quote:\n> Warm\nIlse"), [K, C]);
  assert.deepEqual(colors("# compare:\n## Then\ncold\n## Now\nwarm"), [G, G, C]); // the first is the title's, in columns alone
  assert.deepEqual(colors("# end: Come by\nhopla.example"), [C, G]);
  // White reads on the green, so the field below the figure is the page.
  assert.deepEqual(colors("# number: 42 loaves\nbefore six", { on: "makersmcp" }), ["#1a6b45", "#f6f5f1"]);
});

test("a carousel that was asked to be dark has no light field on any slide, but for one in the brand's own color", () => {
  assert.deepEqual(colors("# number: 42 loaves\nbefore six", { on: "none", theme: "dark" }), ["#323232", "#111111"]);
  let slides = 0;
  for (const on of Object.keys(BRANDS)) {
    const own = fieldsOf(turned({ ...BRANDS[on], theme: "dark" })).C;
    for (const [deck, { outline, lang }] of Object.entries(DECKS)) {
      for (const one of slidesOf(outline, lang)) {
        const { html } = slide(one, turned({ ...BRANDS[on], theme: "dark" }), { shape: "4:5", width: 1080, height: 1350, sign: null, lang, dir: "ltr" }, inHand);
        const light = [...html.matchAll(/--field:(#\w{6})/g)].map(([, color]) => color).filter((color) => color !== own && luminance(color) >= 0.179);
        assert.deepEqual(light, [], `${on} ${deck} ${one.number} ${one.kind}`);
        slides++;
      }
    }
  }
  assert.ok(slides > 500, `${slides}`);
});

test("a field with nothing in it is not drawn, and the large words may be larger then", () => {
  const bare = (outline) => made(outline, { on: "none" });
  for (const outline of ["# cover: Bread", "# text: Bread", "# quote:\n> Bread is patience and a little salt", "# end: Bread"]) {
    assert.deepEqual([bare(outline).plans[0].cls, bare(outline).fields.length], ["one", 1], outline);
  }
  assert.equal(bare("# cover: Bread").of("large").max, 421);
  assert.equal(made("# cover: Bread").of("large").max, 333); // the logo stands below
  // Should that logo go, the slide is one field too, and its words may be as large as there (fit.js).
  for (const kind of ["cover", "end"]) assert.equal(made(`# ${kind}: Bread`).of("large").whole, bare(`# ${kind}: Bread`).of("large").max);
  assert.equal(made("# cover: Bread").fields.length, 2);
});

test("where a sign has to stand, or small words, a color that does not carry them gives way, and large words keep 64 px on it", () => {
  const { C: mud, K: tint } = { C: "#8a7f78", K: "#3a3a3a" };
  assert.deepEqual(colors("# text: Bread\nEvery day", { on: "mud" }), ["#fafafa", mud]);
  assert.deepEqual(colors("# text: Bread\nEvery day", { on: "mud", sign: "@mudlark" }), ["#fafafa", tint]);
  assert.deepEqual(colors("# quote:\n> Warm\nIlse", { on: "mud" }), [tint, "#fafafa"]);
  const { html, of } = made("# text: Bread\nEvery day", { on: "mud" });
  assert.deepEqual([of("line").min, of("large").min], [64, 57]);
  assert.match(html, /class="field low" style="--field:#8a7f78;--ink:#fafafa" data-other="\[&quot;#3a3a3a&quot;,&quot;#fafafa&quot;\]"/);
});

test("the last slide is for its address: it is the larger one, and a line beside it never outgrows it", () => {
  const { of } = made("# end: Come by\nhopla.example/bread\nOpen from six");
  assert.deepEqual([of("address").max, of("line").max, of("line").under], [91, 51, ["address", 1]]);
  assert.equal(made("# end: Come by\nOpen from six\nEvery day").of("line").max, 72);
});

test("a large line that is missing is replaced by the first line of a cover, a picture and an end, and in no other kind", () => {
  const roles = (outline) => made(outline).bounds.map(({ role, max }) => `${role} ${max}`);
  assert.deepEqual(roles("# cover:\nBread\nEvery day"), ["large 333", "line 57"]);
  assert.equal(roles("# end:\nBread\nEvery day")[0], "large 333");
  assert.deepEqual(roles("# picture:\nBread\n![x](wide.png)"), ["large 333"]);
  assert.deepEqual(roles("# text:\nBread\nEvery day"), ["line 185"]);
  assert.deepEqual(roles("# list:\n- Rye\n- Oat\n- Wheat"), ["item 146"]);
});

test("the numbers of a list are drawn as they were written, in the digits of its words, with room for all of them", () => {
  const drawnAs = (outline) => {
    const { html, of } = made(outline);
    return [[...html.matchAll(/<b>([^<]*)<\/b>/g)].map(([, number]) => number), Math.round(of("item").indent * 100) / 100];
  };
  assert.deepEqual(drawnAs("# list: Steps\n08. Knead\n09. Wait"), [["08", "09"], 1.95]);
  assert.deepEqual(drawnAs("# list: مراحل\n۱. خمیر\n۲. پخت"), [["۱", "۲"], 1.35]);
  assert.deepEqual(drawnAs("# list: Steps\n- Knead\n- Wait"), [[], 0]);
});

test("a text of over 90 letters in one large line is drawn and said, with its slide", () => {
  const long = "Bread is patience and a little salt, and whoever has no patience should at least have salt in the house";
  assert.deepEqual(made(`# text: ${long}`).notes, [{
    about: "words", slide: 1, line: null,
    words: `Slide 1 has ${long.length} letters in its large line and nothing under it: `
      + "a short large line, with the rest as lines below it, is read sooner.",
  }]);
  assert.deepEqual(made(`# text: ${long.slice(0, 90)}`).notes, []);
  assert.deepEqual(made(`# text: ${long}\nIlse`).notes, []);
});

test("which logo stands where: in its own colors, else in the field's ink, else the name, which never stands beside a sign", () => {
  const markOf = (outline, options) => {
    const { html } = made(outline, options);
    const [, tag, cls] = /<(img|i|div) class="(mark[^"]*)"/.exec(html) || [];
    return tag ? { mark: { img: "own", i: "ink", div: "name" }[tag], cls } : null;
  };
  const list = "# list: Bread\n- Rye\n- Oat"; // the logo stands on the ground
  const quote = "# quote:\n> Warm\nIlse"; //      and here on the color
  assert.equal(markOf(list, { on: "makersmcp" }).mark, "own");
  assert.equal(markOf(list, { on: "makersmcp", theme: "dark" }).mark, "ink");
  assert.equal(markOf(quote, { on: "hopla" }).mark, "ink"); // Hopla's red logo on its red
  // A brand with files for both pages has the one that is seen.
  const both = { ...BRANDS.makersmcp, logo: { files: [logo("dark", ["#131312"]), logo("light", ["#ffffff"], { ground: "#131312" })] } };
  assert.match(made(list, { on: both, theme: "dark" }).html, /<img class="mark" src="light\.svg"/);
  assert.equal(markOf(list, { on: "plain" }).mark, "name");
  assert.equal(markOf(list, { on: "plain", sign: "@orchard" }), null);
  assert.equal(markOf(list, { on: "none" }), null);
  // What fit.js needs to know: a name to fall back on, but not beside a sign, whether the logo has
  // several colors, whether it may keep them where they are faint, and how large its ink is, on cover and end larger than elsewhere.
  const asked = (outline, options) => JSON.parse(/data-mark="([^"]*)"/.exec(made(outline, options).html)[1].replace(/&quot;/g, "\""));
  const small = { src: "tidewell.svg", many: true, faint: false, area: 2900, low: 28, lowWide: 44, high: 60, wide: 420 };
  assert.deepEqual(asked(list, { on: "tidewell" }), { ...small, word: { name: "Tidewell", size: 40 } });
  const big = { ...small, area: 11500, low: 44, lowWide: 44, high: 116, wide: 520 };
  assert.deepEqual(asked("# cover: Bread", { on: "tidewell", sign: "@tidewell" }), { ...big, word: null });
  const pale = { ...BRANDS.plain, logo: { files: [logo("tidewell", ["#111111", "#ffd400"])] }, logoFile: "source/logo.svg" };
  assert.deepEqual(asked(list, { on: pale, sign: "@orchard" }), { ...small, faint: true, word: null });
});

test("a picture stands where its shape puts it, on a field it does not run into", () => {
  const nameOf = ({ cls, strip }) => cls + (strip ? "+strip" : "");
  const plans = (name, more = "", options) => made(`# picture: Bread\nEvery day\n![x](${name})${more}`, options).plans.map(nameOf);
  assert.deepEqual(plans("wide.png"), ["over"]);
  assert.deepEqual(plans("phone.png"), ["beside", "stand"]);
  assert.deepEqual(plans("phone.png", "", { sign: "@hopla" }), ["beside", "beside+strip", "stand+strip"]);
  assert.deepEqual(plans("tall.png"), ["stand"]);
  assert.deepEqual(made("# picture: Bread\n![x](tall.png \"fill\")").plans[0].cls, "over");
  // Its own height above the seam, and with "fill" half the slide at the least.
  assert.deepEqual(made("# picture: Bread\n![x](wide.png)").plans[0].seams, [608]);
  assert.ok(made("# picture: Bread\n![x](wide.png \"fill\")").plans[0].seams.every((seam) => seam >= 1350 / 2));
  // Its foot meets the field below: a red one gets the next field, whatever color its other sides have.
  assert.deepEqual(colors("# picture: Bread\n![x](ground.png)"), [K, K]);
  assert.deepEqual(colors("# picture: Bread\n![x](wide.png)"), [C, C]);
  // A small or a see-through one tries the page first, and its words stand on another field.
  assert.deepEqual(colors("# picture: Bread\n![x](little.png)"), [G, C]);
  const white = { ...PICTURES["cut-out.png"], edge: G, sides: null };
  assert.deepEqual(colors("# picture: Bread\n![x](cut-out.png)", { picture: () => white })[0], K);
  assert.match(made("# picture: Bread\n![x](little.png)").html, /class="frame object" style="[^"]*--most-wide:600px;--most-high:480px"/);
  assert.deepEqual(plans("cut-out.png"), ["over"]);
});

test("a comparison of pictures takes the first three fields in which neither runs into its own", () => {
  const pair = (first, second) => colors(`# compare: Bread\n## Then\n![x](${first})\n## Now\n![x](${second})`);
  assert.deepEqual(pair("wide.png", "wide.png"), [C, G, K]);
  assert.deepEqual(pair("page.png", "wide.png"), [G, K, C]);
  assert.deepEqual(pair("wide.png", "page.png"), [C, G, K]);
  assert.equal(made("# compare:\n## Then\n![x](phone.png)\n## Now\n![x](tall.png)").plans[0].cls, "pair bare");
});

test("a picture that could not be prepared leaves an empty box, so that the words of its slide are judged all the same", () => {
  const { html, fields } = made("# picture: Bread\n![x](gone.png)", { picture: () => null });
  assert.doesNotMatch(html, /<img src/);
  assert.equal(fields.length, 2);
});

test("words, names, fonts and the sign reach the page as text: none of them ends its element, its attribute or its declaration", () => {
  const evil = "\"><script>alert(1)</script>&amp;'";
  const fonts = { title: { family: `x';} "<b>`, weight: 700 }, body: { family: "Two Words", weight: 400, strong: 700 } };
  const on = { ...brand(evil, "#ffffff", "#111111", "#1a6b45"), fonts };
  const { html } = made("# text: 5 \\< 6 & \"so\"\n`a<b` ~~old~~ **new**", { on, lang: "en\"onload=x" });
  assert.doesNotMatch(html, /<script|"onload|<b>[^n]/);
  assert.match(html, /5 &lt; 6 &amp; &quot;so&quot;/);
  assert.match(html, /<code>a&lt;b<\/code> <s>old<\/s> <b>new<\/b>/);
  assert.match(html, /--title:'x\\27 \\3b \\7d {2}\\22 \\3c b\\3e ', sans-serif;/);
  assert.match(html, /--body:'Two Words', sans-serif;/);
  assert.match(made("# text: a", { on: "none", sign: "<i>@" }).html, /<div class="sign"[^>]*>&lt;i>@<\/div>/);
});

test("the style sheet holds no color, font or address of its own, and nothing but the slide", () => {
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|url\(|@import|@font-face/i);
  for (const each of ["border-radius", "box-shadow", "gradient", "opacity"]) assert.ok(!css.includes(each), each);
});
