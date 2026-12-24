"use strict";

// lib/look.js: which fields a brand has, the ink on each, which of them stands behind a
// picture, and which file of a logo is seen on one. No page is needed for any of it.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB } = require("./helpers");
const { SCALE, turned, fieldsOf, unused, apart, logoOn } = require(path.join(LIB, "look"));
const { contrast, mix, rgb } = require(path.join(LIB, "color"));
const { BRANDS, brand, logo } = require("./look-helpers");

const fieldsAndInks = (of) => {
  const { C, K, G, ink } = fieldsOf(of);
  return { C, K, G, inks: [C, K, G].map(ink) };
};

test("a strong and a pale color are a field as they are, with the better of ground and ink on each", () => {
  // Small words do not read on Hopla's red in its ground (3.2:1), but in its ink they do (5.4:1).
  assert.deepEqual(fieldsAndInks(BRANDS.hopla), { C: "#ff4a1c", K: "#1b1210", G: "#fff9f5", inks: ["#1b1210", "#fff9f5", "#1b1210"] });
  assert.deepEqual(fieldsAndInks(BRANDS.tidewell), { C: "#cfe5ec", K: "#12303a", G: "#ffffff", inks: ["#12303a", "#ffffff", "#12303a"] });
  assert.deepEqual(fieldsAndInks(BRANDS.makersmcp), { C: "#1a6b45", K: "#131312", G: "#f6f5f1", inks: ["#f6f5f1", "#f6f5f1", "#131312"] });
});

test("there are three fields without a color too: the ink is one, and the ground with 14 % of it in it another", () => {
  assert.deepEqual(fieldsAndInks(BRANDS.none), { C: "#111111", K: "#dedede", G: "#ffffff", inks: ["#ffffff", "#111111", "#111111"] });
  // A color as good as the page is none.
  assert.ok(apart("#f2f5f4", "#ffffff") < 0.07);
  assert.deepEqual(fieldsAndInks(BRANDS.mist), fieldsAndInks({ ...BRANDS.mist, color: null }));
  // One that is nearly the ink stays, and the mixture takes the ink's field.
  const navy = fieldsOf(BRANDS.navy);
  assert.deepEqual([navy.C, navy.K, navy.G], ["#14224a", mix("#101c3c", "#ffffff", 0.86), "#ffffff"]);
});

test("the theme that was asked for turns ground and ink where the brand's own page is the other one, and only there", () => {
  const { hopla, night } = BRANDS;
  const fields = (one, theme) => [turned({ ...one, theme })].map(({ ground, ink, home }) => [ground, ink, home])[0];
  assert.deepEqual(fields(hopla, null), ["#fff9f5", "#1b1210", "#fff9f5"]);
  assert.deepEqual(fields(hopla, "light"), ["#fff9f5", "#1b1210", "#fff9f5"]);
  assert.deepEqual(fields(hopla, "dark"), ["#1b1210", "#fff9f5", "#fff9f5"]);
  assert.deepEqual(fields(night, null), ["#0a0a0a", "#ececec", "#0a0a0a"]);
  assert.deepEqual(fields(night, "light"), ["#ececec", "#0a0a0a", "#0a0a0a"]);
  assert.equal(fieldsOf(turned({ ...hopla, theme: "dark" })).G, "#1b1210");
});

// "Make it dark" made the cover of a brand without a color a white one, as the ink stood in
// for the color, and the slides after it dark.
test("on a page that was asked to be dark tones of it take the place of the light ink, for a brand without a color both of them", () => {
  const dark = (one) => fieldsAndInks(turned({ ...one, theme: "dark" }));
  assert.deepEqual(dark(BRANDS.none), { C: "#323232", K: "#545454", G: "#111111", inks: ["#ffffff", "#ffffff", "#ffffff"] });
  assert.deepEqual(dark({ ...BRANDS.night, color: null }), { C: mix("#ececec", "#0a0a0a", 0.86), K: mix("#ececec", "#0a0a0a", 0.72), G: "#0a0a0a", inks: ["#ececec", "#ececec", "#ececec"] });
  // Small words read on all three and each is seen beside the others, also where the page is as light as a dark one can
  // be: no lighter tone carries them there, so its tones are darker.
  for (const ground of ["#111111", "#0b1020", "#3a2a5a", "#004d40", "#7a1f2b", "#1a6b45", "#6a6a6a"]) {
    const { C, K, G, carries } = fieldsOf({ ...BRANDS.none, ground, ink: "#ffffff", theme: "dark" });
    for (const field of [C, K, G]) assert.ok(carries(field), `${field} on ${ground}`);
    for (const [one, other] of [[C, G], [K, G], [K, C]]) assert.ok(apart(one, other) > 0.07, `${one} beside ${other}`);
  }
  // A color is the field it was, and a quote stands on a tone beside it. One like the first tone leaves it the second.
  assert.deepEqual(dark(BRANDS.hopla), { C: "#ff4a1c", K: "#3b3230", G: "#1b1210", inks: ["#1b1210", "#fff9f5", "#fff9f5"] });
  assert.equal(dark({ ...BRANDS.none, color: "#363636" }).K, "#545454");
  // A brand's own dark page stays as it was drawn, and so does a light one.
  assert.equal(fieldsOf({ ...BRANDS.night, color: null }).C, "#ececec");
  assert.equal(fieldsOf(turned({ ...BRANDS.none, theme: "light" })).C, "#111111");
});

test("a color that can hardly be told from the page is named as one that no slide has", () => {
  assert.equal(unused(turned({ ...BRANDS.none, color: "#111111", theme: "dark" })), true);
  assert.equal(unused(BRANDS.mist), true);
  for (const one of ["none", "hopla", "night", "navy", "tidewell"]) assert.equal(unused(BRANDS[one]), false, one);
});

// How far a color went, as the largest step of one of its three parts.
const moved = (from, to) => Math.max(...rgb(from).map((v, i) => Math.abs(v - rgb(to)[i])));

test("a color that nearly carries small words is moved until it does, by a few hundredths; one that is far from it stays", () => {
  const red = brand("Kettle", "#ffffff", "#252525", "#e23636");
  assert.equal(contrast("#e23636", "#ffffff").toFixed(2), "4.36");
  const { C, ink, carries } = fieldsOf(red);
  assert.equal(C, mix("#e23636", "#252525", 0.03));
  assert.equal(ink(C), "#ffffff");
  assert.ok(contrast(C, "#ffffff") >= 4.5 && carries(C) && moved("#e23636", C) <= 6);
  const mud = fieldsOf(BRANDS.mud);
  assert.deepEqual([mud.C, mud.carries(mud.C), mud.carries(mud.K), mud.carries(mud.G)], ["#8a7f78", false, true, true]);
  // A brand's own ink may be too pale to move a color toward: that ends, with the color as it is.
  assert.equal(contrast("#7a7a7a", "#ffffff").toFixed(2), "4.29");
  assert.equal(fieldsOf(brand("Faint", "#ffffff", "#8a8a8a", "#7a7a7a")).C, "#7a7a7a");
});

test("a picture gets the first field that stands apart from all its sides, else the one farthest from them", () => {
  const { C, K, G, behind } = fieldsOf(BRANDS.hopla);
  assert.equal(behind([C, K, G], ["#4b6a88"]), C);
  assert.equal(behind([C, K, G], ["#ff5a2c"]), K);
  assert.equal(behind([C, K, G], ["#ff5a2c", "#201512"]), G);
  assert.equal(behind([G, K, C], ["#ffffff", "#101010"]), C);
  // One side is all it takes, and where every field is near a side the least near one is it.
  const sides = ["#ff4a1c", "#1b1210", "#f3ece6"];
  const nearest = (field) => Math.min(...sides.map((side) => apart(field, side)));
  assert.ok([C, K, G].every((field) => nearest(field) < 0.12));
  assert.equal(behind([C, K, G], sides), G);
});

test("a logo stands on a field in its own colors where its weakest part is seen there as well as on its own page", () => {
  const dark = logo("dark", ["#131312"]);
  const light = logo("light", ["#ffffff"], { ground: "#131312" });
  const pair = logo("pair", ["#131312", "#ffd54a"]);
  const name = ({ file, own }) => [file.src, own];
  assert.deepEqual(name(logoOn([dark, light], "#f6f5f1", "#f6f5f1")), ["dark.svg", true]);
  assert.deepEqual(name(logoOn([dark, light], "#1a6b45", "#f6f5f1")), ["light.svg", true]);
  assert.deepEqual(name(logoOn([dark], "#12303a", "#f6f5f1")), ["dark.svg", false]);
  // Yellow has 1.4:1 on white, where the brand has it itself: there it stands as it is. On
  // its own yellow it would be gone.
  assert.deepEqual(name(logoOn([pair], "#ffffff", "#ffffff")), ["pair.svg", true]);
  assert.deepEqual(name(logoOn([pair], "#ffd54a", "#ffffff")), ["pair.svg", false]);
  // Of a part drawn in several lights the quarter seen best counts, so a shine in it is not
  // what it is judged by.
  assert.equal(logoOn([{ ...dark, parts: [[0, 0, 0, 0.9]] }], "#ffffff", "#ffffff").own, true);
});

test("a logo that all but melts into a field stands there in the field's ink, whatever ground it is said to have, and one given by hand has to be seen by itself", () => {
  const own = (file, field, home) => logoOn([file], field, home).own;
  const white = logo("white", ["#ffffff"]);
  for (const page of ["#ffffff", "#f6f5f1"]) {
    assert.equal(own(white, page, null), false, page);
    assert.equal(own(white, page, page), false, page);
    assert.equal(own({ ...white, ground: page }, page, page), false, page);
    assert.equal(own(white, "#1a6b45", null), true);
  }
  // Orange has 2.6:1 on white: good enough where the brand has it so, else it stands in ink.
  const orange = logo("orange", ["#ff7a1c"]);
  assert.deepEqual([own(orange, "#ffffff", "#ffffff"), own(orange, "#ffffff", null)], [true, false]);
  // One of many colors cannot stand in one ink, so by hand it keeps a pale part and no part that is gone.
  assert.equal(own(logo("two", ["#131312", "#ff7a1c"]), "#ffffff", null), true);
  assert.equal(own(logo("two", ["#131312", "#ffffff"]), "#f6f5f1", null), false);
});

test("a logo of many colors given by hand is faint where one part is seen well and none is gone, and may stay so", () => {
  const faint = (colors, field, home = null) => logoOn([logo("many", colors)], field, home).faint;
  assert.equal(faint(["#131312", "#ffd400"], "#ffffff"), true);
  assert.equal(faint(["#ffd400", "#ffe14d"], "#ffffff"), false); // no part is seen well
  assert.equal(faint(["#131312", "#ffffff"], "#ffffff"), false); // one is gone
  assert.equal(faint(["#131312", "#ff7a1c"], "#ffffff"), false); // it is seen
  assert.equal(faint(["#ffd400"], "#ffffff"), false); // it can stand in ink
  assert.equal(faint(["#131312", "#ffd400"], "#ffffff", "#131312"), false); // a brand's has a name to stand for it
});

test("each size of the scale is about an eighth larger than the last", () => {
  SCALE.slice(2).forEach((size, at) => assert.ok(size / SCALE[at + 1] > 1.1 && size / SCALE[at + 1] < 1.15, String(size)));
  assert.deepEqual([SCALE[0], SCALE[1], SCALE.at(-1)], [33, 40, 760]);
});
