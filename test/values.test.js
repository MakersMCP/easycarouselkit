"use strict";

// lib/call.js past what build() asks of it (build.test.js): the values of an earlier
// carousel, those of a call put over them and what a run goes by; and lib/color.js.

const assert = require("node:assert/strict");
const test = require("node:test");
const { VALUES, SHAPES, earlier, merged, leftBehind, settled } = require("../skills/easycarouselkit/scripts/lib/call");
const color = require("../skills/easycarouselkit/scripts/lib/color");

test("what an earlier carousel.json has under call is checked as a call's own, by the names a run writes, and a value of another form is refused by its name with nothing of what it held", () => {
  const call = { for: ["linkedin"], shape: "1:1", color: "#1a6b45", logo: "source/logo.svg", sign: "@acme", pdf: "text" };
  assert.deepEqual(earlier(call), call);
  assert.deepEqual(earlier(JSON.parse('{"__proto__": {"shape": "1:1"}, "wat": 1}')), {});
  const none = "carousel.json holds a call easycarouselkit did not write";
  for (const wrong of [null, [], "x", 5]) assert.throws(() => earlier(wrong), { message: none });
  for (const [name, value] of [["for", "linkedin"], ["for", []], ["for", [5]], ["for", ["SECRET"]], ["shape", 5], ["shape", "SECRET"], ["ink", null], ["sign", "SECRET".repeat(1000)], ["font", ""], ["logo", {}], ["lang", "SECRET-"]]) assert.throws(() => earlier({ [name]: value }), { message: `${none}: its ${name} is not one a run writes` }, `${name}: ${JSON.stringify(value)}`);
  // An ink that no longer can be read is told as in a call.
  assert.throws(() => earlier({ ink: "#777777", ground: "#ffffff" }), /reads at 4\.4:1/);
});

test("a call's values go over the earlier ones; a new brand leaves behind what was given for the old one's look, unless the call gives it anew, and the rest stays", () => {
  const before = {
    for: ["x"], shape: "1:1", theme: "dark", color: "#1a6b45", ground: "#f6f5f1", ink: "#131312", logo: "source/logo.svg", font: "Inter",
    sign: "@acme", lang: "de", pdf: "none",
  };
  assert.deepEqual(merged(before, { shape: "4:5", sign: "none" }), { ...before, shape: "4:5", sign: "none" });
  // A ground given now is a page of its own, so the light or dark asked for before goes, unless the call asks for it too.
  assert.deepEqual(merged({ theme: "light", color: "#1a6b45" }, { ground: "#101010" }), { color: "#1a6b45", ground: "#101010" });
  assert.deepEqual(merged({ theme: "light" }, { ground: "#101010", theme: "dark" }), { ground: "#101010", theme: "dark" });
  assert.deepEqual(merged({ theme: "light", ground: "#ffffff" }, { ink: "#222222" }), { theme: "light", ground: "#ffffff", ink: "#222222" });
  assert.deepEqual(
    merged(before, {}, { brand: true }), { for: ["x"], shape: "1:1", theme: "dark", sign: "@acme", lang: "de", pdf: "none" },
  );
  assert.deepEqual(
    merged({ logo: "none", font: "Inter", ground: "#ffffff" }, { font: "Lora", ink: "#eeeeee" }, { brand: true }),
    { ink: "#eeeeee", font: "Lora" },
  );
  assert.deepEqual(leftBehind(before, merged(before, { font: "Lora" }, { brand: true })), ["color", "ground", "ink", "logo"]);
  assert.deepEqual(leftBehind({ shape: "1:1", theme: "dark" }, {}), []);
  // Each alone could be read; together they cannot.
  assert.throws(() => merged({ ground: "#ffffff" }, { ink: "#eeeeee" }), /^Error: --ink #eeeeee on --ground #ffffff reads at 1\.1:1/);
});

test("what nobody chose: 4:5, but upright for TikTok alone; a PDF with text, and none for a card; no sign", () => {
  assert.deepEqual(settled({}, 5), { for: [], shape: "4:5", width: 1080, height: 1350, sign: null, pdf: "text" });
  assert.deepEqual(settled({}, 1).pdf, "none");
  assert.deepEqual(
    settled({ pdf: "pictures", sign: "none" }, 1), { for: [], shape: "4:5", width: 1080, height: 1350, sign: null, pdf: "pictures" },
  );
  const shape = (given) => settled(given, 5).shape;
  assert.deepEqual(
    [shape({ for: ["tiktok"] }), shape({ for: ["tiktok", "x"] }), shape({ for: ["tiktok"], shape: "1:1" })], ["9:16", "4:5", "1:1"],
  );
  assert.equal(settled({ sign: "@acme" }, 2).sign, "@acme");
  assert.deepEqual([...SHAPES.values()].map(({ width }) => width), [1080, 1080, 1080]);
  assert.equal(VALUES.size, 11);
});

test("colors: read with or without #, contrast as WCAG 2 counts it, laid over one another as CSS does, and a contrast told is never rounded up", () => {
  assert.deepEqual(["#ABC", " 1a6b45 ", "1a6b4", "red", "#1a6b45ff"].map(color.parse), ["#aabbcc", "#1a6b45", null, null, null]);
  assert.equal(color.contrast("#000000", "#ffffff"), 21);
  assert.equal(color.contrast("#ffffff", "#777777").toFixed(4), "4.4781");
  assert.equal(color.contrast("#1a6b45", "#1a6b45"), 1);
  assert.equal(color.mix("#ffffff", "#000000", 0.5), "#808080");
  assert.equal(color.mix("#102030", "#ffffff", 0), "#102030");
  assert.equal(color.ratio(4.4999), "4.4:1");
  assert.equal(color.ratio(4.5), "4.5:1");
  assert.equal(color.hex([300, -5, 127.6]), "#ff0080");
});
