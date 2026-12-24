"use strict";

// lib/slides.js: which fields a kind of slide has, what may stand in them and how large, as
// the HTML says it to lib/fit.js. How it comes out in Chrome is in the fit-*.test.js files.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB } = require("./helpers");
const { turned, fieldsOf } = require(path.join(LIB, "look"));
const { contrast, isDark } = require(path.join(LIB, "color"));
const { slide, css } = require(path.join(LIB, "slides"));
const { BRANDS, PICTURES, SHAPES, brand, logo, slidesOf } = require("./look-helpers");
const { DECKS } = require("./look-decks");

// A slide as HTML, taken apart: its fields with their colors in the order they stand, its plans,
// the bounds of its texts by their part.
const inHand = (name) => PICTURES[name] || null;
function made(outline, { on = "hopla", shape = "4:5", sign = null, theme = null, picture = inHand, lang = "en" } = {}) {
  const own = typeof on === "string" ? BRANDS[on] : on;
  const [width, height] = SHAPES[shape];
  const { html, notes, onLight, fields: all } = slide(
    slidesOf(outline)[0], turned({ ...own, theme }), { shape, width, height, sign, lang, dir: "ltr" }, picture,
  );
  const plain = (text) => JSON.parse(text.replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&amp;/g, "&"));
  const colored = html.matchAll(/<div class="(?:field|frame) ?([^"]*)" style="--field:(#\w{6});--ink:(#\w{6})/g);
  const fields = [...colored].map(([, cls, color, ink]) => ({ cls: cls.trim(), color, ink }));
  const bounds = [...html.matchAll(/data-fit="([^"]*)"/g)].map(([, text]) => plain(text));
  const plans = plain(/data-plans="([^"]*)"/.exec(html)[1]);
  assert.deepEqual(all, fields.map(({ color }) => color));
  return { html, notes, onLight, fields, bounds, plans, of: (role) => bounds.find((one) => one.role === role) };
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
        const light = [...html.matchAll(/--field:(#\w{6})/g)].map(([, color]) => color).filter((color) => color !== own && !isDark(color));
        assert.deepEqual(light, [], `${on} ${deck} ${one.number} ${one.kind}`);
        slides++;
      }
    }
  }
  assert.ok(slides > 500, `${slides}`);
});

// "ground" was given as the page the slides stand on, and the cover, the end and a quote stood on a tone of it.
test("on a dark page without a color the cover, the end and what was said stand on the page that was asked for, and a tone is below them", () => {
  const on = { ...BRANDS.none, ground: "#0f2a43", ink: "#ffffff" };
  const [page, tone] = ["#0f2a43", fieldsOf(turned({ ...on, theme: "dark" })).C];
  const dark = (outline) => colors(outline, { on, theme: "dark" });
  assert.deepEqual(dark("# cover: Bread\nEvery day"), [page, tone]);
  assert.deepEqual(dark("# end: Come by\nhopla.example"), [page, tone]);
  assert.deepEqual(dark("# quote:\n> Warm\nIlse"), [page, tone]);
  assert.deepEqual(dark("# text: Bread\nEvery day"), [page, tone]);
  for (const outline of ["# cover: Bread", "# end: Bread", "# quote:\n> Bread", "# text: Bread"]) assert.deepEqual(dark(outline), [page], outline);
  // With a color the slides are as they were, but for a quote that is all there is.
  const own = { on: { ...BRANDS.hopla, name: "", logo: null }, theme: "dark" };
  assert.deepEqual([colors("# cover: Bread\nEvery day", own), colors("# quote:\n> Warm\nIlse", own)], [[C, K], ["#3b3230", C]]);
  assert.deepEqual([colors("# quote:\n> Warm", own), colors("# quote:\n> Warm", { ...own, theme: "light" })], [[K], [K]]);
});

// Let down onto a field of another color, the round foot of a 3 or an 8 was cut off flat.
test("a figure grows out of the field below only where it has that field's color", () => {
  const grows = (options) => made("# number: 38 loaves\nbefore six", options).of("figure").grows;
  assert.deepEqual([grows(), grows({ on: "makersmcp" }), grows({ on: "none" })], [true, true, true]);
  assert.deepEqual([grows({ on: "none", theme: "dark" }), grows({ on: "hopla", theme: "dark" })], [false, true]);
  assert.equal(grows({ on: { ...BRANDS.none, ink: "#475569", color: "#f97316" } }), false);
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

// "Give it as ground" was the advice for a card in one color, and the card was then in a darker tone of it.
test("a quote stands on a ground that was given by hand as it was given, and on a tone of a brand's own", () => {
  const field = (more, who = "") => colors(`# quote:\n> Warm${who}`, { on: { ...BRANDS.none, ground: "#ff7a1c", ...more } });
  assert.deepEqual([field({ asked: true }), field({ asked: true }, "\nIlse")], [["#ff7a1c"], ["#ff7a1c", "#111111"]]);
  assert.deepEqual([field({}), field({}, "\nIlse")], [["#de6b1a"], ["#de6b1a", "#111111"]]);
  // With a color there are two fields of the brand's for it, as on every page.
  assert.deepEqual([field({ asked: true, color: "#1a6b45" }), field({ asked: true, color: "#1a6b45" }, "\nIlse")], [["#111111"], ["#111111", "#1a6b45"]]);
});

// On a dark page without a color the logo stood on the tone below the words, which took one of its colors away.
test("a logo of several colors that the dark page shows and its tone does not has the page under it on cover and end", () => {
  const two = (colors) => ({ ...BRANDS.none, name: "Sundry", logo: { files: [logo("sundry", colors, { ground: "#ffffff" })] } });
  const coverOf = (on) => {
    const { html, fields } = made("# cover: Bread\nEvery day", { on, theme: "dark" });
    return [fields.map(({ color }) => color), /<img class="mark"/.test(html)];
  };
  assert.deepEqual(coverOf(two(["#2563eb", "#ffffff"])), [["#323232", "#111111"], true]);
  // One that both show, one that neither shows and one of a single color, which can stand in ink, leave the page where it was.
  for (const colors of [["#ff7a1c", "#ffffff"], ["#111111", "#2563eb"], ["#2563eb"]]) {
    assert.deepEqual(coverOf(two(colors))[0], ["#111111", "#323232"], colors.join());
  }
  // A carousel that begins with a photo has that logo on its first slide too: the page is under the words there.
  const photo = (on) => made("# Bread\n![x](wide.png)", { on, theme: "dark" }).fields.map(({ color }) => color).at(-1);
  assert.deepEqual([photo(two(["#2563eb", "#ffffff"])), photo(two(["#ff7a1c", "#ffffff"]))], ["#111111", "#323232"]);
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

const drawing = (color, more) => ({ ...PICTURES["cut-out.png"], edge: color, sides: { top: color, right: color, bottom: color, left: color }, ...more });

test("a drawing in dark lines keeps a dark slide where it is seen there, and is named where it had to have a light one", () => {
  const one = (color, outline = "# picture: Bread\n![x](icon.svg)", on = "none") => {
    const { fields, onLight } = made(outline, { on, theme: "dark", picture: () => drawing(color) });
    return [fields.map((field) => field.color), onLight];
  };
  assert.deepEqual(one("#ffffff"), [["#111111", "#323232"], []]);
  assert.deepEqual(one("#000000"), [["#545454", "#323232"], []]);
  assert.deepEqual(one("#2b2b2b"), [["#ffffff", "#323232"], ["icon.svg"]]);
  assert.deepEqual(one("#2b2b2b", "# picture:\n![x](icon.svg)"), [["#ffffff"], ["icon.svg"]]);
  assert.deepEqual(one("#2b2b2b", undefined, "hopla"), [[C, "#3b3230"], []]);
  // A dark window with round corners is see-through too, and no drawing: the whole of it is seen on a dark field.
  const window = (outline) => made(outline, { on: "none", theme: "dark", picture: () => drawing("#1e1e1e", { solid: 0.98 }) });
  const alone = window("# picture: Bread\n![x](icon.svg)");
  assert.deepEqual([alone.fields.map((field) => field.color), alone.onLight], [["#545454", "#323232"], []]);
  const two = window("# compare: Bread\n## Then\n![x](a.png)\n## Now\n![x](b.png)");
  assert.deepEqual([two.onLight, two.fields.every(({ color }) => isDark(color))], [[], true]);
  // On a page nobody asked to be dark a light field is nothing to tell.
  assert.deepEqual(made("# picture: Bread\n![x](icon.svg)", { on: "none", picture: () => drawing("#2b2b2b") }).onLight, []);
});

test("in a comparison on a dark page a light field is taken for a see-through picture alone, and that one is named", () => {
  const pair = (first, second) => {
    const { fields, onLight } = made("# compare: Bread\n## Then\n![x](a.png)\n## Now\n![x](b.png)", {
      on: "none", theme: "dark", picture: (name) => (name === "a.png" ? first : second),
    });
    return [fields.map(({ color }) => color), onLight];
  };
  const [photo, lines, white] = [drawing("#2b2b2b", { clear: false }), drawing("#2b2b2b"), drawing("#ffffff")];
  assert.deepEqual(pair(white, white), [["#323232", "#111111", "#545454"], []]);
  assert.deepEqual(pair(lines, white), [["#545454", "#ffffff", "#111111"], ["a.png"]]);
  assert.deepEqual(pair(white, lines), [["#545454", "#111111", "#ffffff"], ["b.png"]]);
  assert.deepEqual(pair(lines, lines), [["#111111", "#ffffff", "#dedede"], ["a.png", "b.png"]]);
  // A window in near black beside the drawing: the drawing lay on the page at 1.0:1, and nobody was told.
  const window = drawing("#0d1117", { clear: false });
  assert.deepEqual(pair(lines, window), [["#111111", "#ffffff", "#545454"], ["a.png"]]);
  assert.deepEqual(pair(window, lines), [["#111111", "#545454", "#ffffff"], ["b.png"]]);
  // Two photos that no order shows keep the dark fields of every slide.
  const gray = (...all) => ({ ...photo, sides: { top: all[0], right: all[1], bottom: all[2], left: all[0] } });
  const all = gray("#111111", "#323232", "#545454");
  assert.deepEqual(pair(all, all), [["#323232", "#111111", "#545454"], []]);
});

// The sign lay on the picture's field with the brand's color there, on which it could not be read.
test("a picture alone has its sign on its own field, so that field is one that carries small words", () => {
  const sides = { top: "#fafafa", right: "#3a3a3a", bottom: "#fafafa", left: "#3a3a3a" };
  const fields = (sign) => made("# picture:\n![x](cut-out.png)", { on: "mud", sign, picture: () => drawing("#fafafa", { sides }) }).fields;
  assert.deepEqual(fields(null).map(({ color }) => color), ["#8a7f78"]);
  const signed = fields("@mudlark");
  assert.equal(signed.length, 2);
  for (const { color, ink } of signed) assert.ok(contrast(color, ink) >= 4.5, `${ink} on ${color}`);
});

// An icon of 24 by 24 was drawn 48 pixels large on a slide of 1080.
test("a drawing in .svg is as large as its slide allows, whatever size its file names", () => {
  const most = (type) => {
    const { html } = made("# picture: Bread\n![x](icon)", { on: "none", picture: () => drawing("#111111", { type, width: 24, height: 24 }) });
    return /--most-wide:(\d+)px;--most-high:(\d+)px/.exec(html).slice(1).map(Number);
  };
  assert.deepEqual([most("svg"), most("png")], [[1080, 1350], [48, 48]]);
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
