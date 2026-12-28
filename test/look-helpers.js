"use strict";

// What the tests of the look share: made-up brands, slides written as an outline, one page
// of Chrome in which they are laid out, and what stands there afterwards, as plain facts.
//
// Rules are held here and not pixels: the one font every computer has is the kit's own test
// font, which has Latin letters in one weight, so other scripts are drawn in whatever there is.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { LIB } = require("./helpers");
const { SCALE, turned } = require(path.join(LIB, "look"));
const { slide, css } = require(path.join(LIB, "slides"));
const { lay, tooMany } = require(path.join(LIB, "fit"));
const { UNITS } = require(path.join(LIB, "figure"));
const { luminance, contrast } = require(path.join(LIB, "color"));
const { read, wordsOf } = require(path.join(LIB, "outline"));
const { launch } = require(path.join(LIB, "chrome"));

const SHAPES = { "4:5": [1080, 1350], "1:1": [1080, 1080], "9:16": [1080, 1920] };
const FOOT = 422; // of a 9:16 slide, under what the place lays over it

// ─── brands ───────────────────────────────────────────────────────────────

function svg(width, height, shapes) {
  const sizes = `width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" ${sizes}>${shapes}</svg>`);
}

// A logo as pictures.js hands it over: an .svg of one part in each color, with the light of
// each. `empty`: the air its file has around them, in shares of its height. `bare`: it is a sign
// alone, whose brand's name stands beside it on cover, end and card.
function logo(name, colors, { wide = 300, high = 100, empty = 0, ground = null, bare = false } = {}) {
  const air = high * empty;
  const part = (wide - 20 * (colors.length - 1)) / colors.length;
  const shapeOf = (color, at) =>
    `<rect x="${air + at * (part + 20)}" y="${air}" width="${part}" height="${high}" rx="20" fill="${color}"/>`;
  const [width, height] = [wide + 2 * air, high + 2 * air];
  const bytes = svg(width, height, colors.map(shapeOf).join(""));
  const parts = colors.map((color) => [luminance(color)]);
  return { src: `${name}.svg`, mime: "image/svg+xml", bytes, width, height, ground, one: colors.length === 1, bare, parts };
}

const FONTS = { title: { family: "Inter", weight: 700 }, body: { family: "Inter", weight: 400, strong: 700 } };
const brand = (name, ground, ink, color, files = [], more = {}) => ({
  name, ground, ink, color, theme: null, fonts: FONTS, stand: "", mono: "monospace", logo: files.length ? { files } : null, ...more,
});
const BRANDS = {
  // A strong color, a pale one, none at all, nothing at all, and a dark page.
  hopla: brand("Hopla", "#fff9f5", "#1b1210", "#ff4a1c", [logo("hopla", ["#ff4a1c"])]),
  tidewell: brand("Tidewell", "#ffffff", "#12303a", "#cfe5ec", [logo("tidewell", ["#12303a", "#5fa8bd"], { wide: 420 })]),
  makersmcp: brand("MakersMCP", "#f6f5f1", "#131312", "#1a6b45", [logo("makersmcp", ["#131312"], { empty: 0.4 })]),
  plain: brand("Orchard Row", "#ffffff", "#111111", null),
  none: brand("", "#ffffff", "#111111", null),
  night: brand("Lantern", "#0a0a0a", "#ececec", "#e2b04a", [logo("lantern", ["#e2b04a", "#ececec"])]),
  // A color that carries large words alone, one that is the ink, one that is the page.
  mud: brand("Mudlark", "#fafafa", "#3a3a3a", "#8a7f78", [logo("mudlark", ["#3a3a3a"], { wide: 100 })]),
  navy: brand("Harbour and Sons of Aberdeen", "#ffffff", "#101c3c", "#14224a"),
  mist: brand("Mist", "#ffffff", "#12303a", "#f2f5f4"),
};

// ─── pictures ─────────────────────────────────────────────────────────────

// Pictures as pictures.js hands them over, made of flat colors: a name says its sides, its
// color and, where its sides are not all alike, which of them has another one.
function madePicture(name, width, height, color, { clear = false, sides = {}, type = "jpeg" } = {}) {
  const other = Object.values(sides)[0];
  const band = other ? `<rect width="${width}" height="${height / 2}" ${sides.bottom ? `y="${height / 2}"` : ""} fill="${other}"/>` : "";
  const shape = clear
    ? `<circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 2}" fill="${color}"/>`
    : `<rect width="${width}" height="${height}" fill="${color}"/>${band}`;
  const bytes = svg(width, height, shape);
  const all = { top: color, right: color, bottom: color, left: color, ...sides };
  return { named: name, src: name, mime: "image/svg+xml", bytes, type, width, height, clear, edge: color, flat: true, sides: all };
}
const PICTURES = Object.fromEntries([
  madePicture("wide.png", 1920, 1080, "#4b6a88"),
  madePicture("long.png", 2400, 700, "#20303c"),
  madePicture("phone.png", 1170, 2532, "#c9d6df"),
  madePicture("tall.png", 1200, 1800, "#6f8f4e"),
  madePicture("square.png", 1500, 1500, "#b04a5a"),
  madePicture("little.png", 300, 240, "#7a5ea8"),
  madePicture("cut-out.png", 900, 900, "#d94f2b", { clear: true, type: "png" }),
  madePicture("page.png", 1600, 1000, "#ffffff"),
  madePicture("ground.png", 1600, 1000, "#4b6a88", { sides: { bottom: "#ff4a1c" } }),
].map((one) => [one.src, one]));

// ─── the page ─────────────────────────────────────────────────────────────

const FONT = path.join(__dirname, "fixtures", "inter-latin-400.woff2");
let browser;
let page;

// Starts Chrome with one page in which slide after slide is laid out.
async function open() {
  browser = await launch();
  const logos = Object.values(BRANDS).flatMap((one) => one.logo?.files || []);
  const files = Object.fromEntries([...logos, ...Object.values(PICTURES)].map((one) => [one.src, { bytes: one.bytes, mime: one.mime }]));
  files["inter.woff2"] = { bytes: fs.readFileSync(FONT), mime: "font/woff2" };
  const face = "@font-face{font-family:Inter;src:url(inter.woff2);font-weight:100 900}";
  const html = `<!doctype html><title>x</title><style>${face}html,body{margin:0}${css}</style><p style="font-family:Inter">x</p>`;
  page = await browser.openPage(html, { width: 1080, height: 1920, files });
}
const close = () => browser && browser.close();

// The slides of an outline, each of which says its kind. A fault of the outline is one of the test.
function slidesOf(outline, lang = "") {
  const { slides, faults } = read(outline, { lang });
  assert.deepEqual(faults, []);
  return slides;
}

// One slide laid out: what lay() gave, `html`, `notes`, and the facts of seen(). `one` is an
// outline of one slide or a Slide of outline.js. A brand is given by name or whole.
async function drawn(one, { on = "hopla", shape = "4:5", sign = null, card = false, lang = "en", theme = null } = {}) {
  const dir = ["ar", "he"].includes(lang) ? "rtl" : "ltr";
  const it = typeof one === "string" ? slidesOf(one, lang)[0] : one;
  const own = typeof on === "string" ? BRANDS[on] : on;
  const [width, height] = SHAPES[shape];
  const { html, notes } = slide(it, turned({ ...own, theme }), { shape, width, height, sign, card, lang, dir }, (name) => PICTURES[name] || null);
  const got = await page.evaluate(`(async () => {
    document.body.innerHTML = ${JSON.stringify(html)};
    await Promise.all([...document.images].map((image) => image.decode()));
    const began = performance.now();
    const laid = await (${lay})(${JSON.stringify(SCALE)}, ${JSON.stringify(UNITS)});
    return { ...laid, took: performance.now() - began, ...(laid.fault ? {} : (${seen})()) };
  })()`, 30_000);
  return { ...got, html, notes, slide: it, shape, width, height, signText: sign, brand: own, foot: height - (shape === "9:16" ? FOOT : 0) };
}

// In the page: what is drawn there.
//   fields    { cls, color, left, top, right, bottom }, those of a picture too
//   lines     { part, at: the number of its part, text, size, color, ground, heavy, left, right, top, bottom of its
//             ink, base: the line it stands on, field: the number of its field, command: it is one command alone }
//   pictures  { src, field, left, top, right, bottom: of what is seen of it, whole: nothing is cut off }
//   mark, sign  a box, { kind: "own" | "ink" | "name" } with the mark; null where there is none. Of a
//             mark with the name beside it `picture` is the logo's own box and `name` the name's
//   commands  the size of each command
//   loose     words that stand on no field's color
function seen() {
  const pen = document.createElement("canvas").getContext("2d");
  const drawnOnes = (selector) => [...document.querySelectorAll(selector)].filter((one) => one.getClientRects().length);
  const boxOf = (one) => {
    const { left, top, right, bottom } = one.getBoundingClientRect();
    return rounded({ left, top, right, bottom });
  };
  const rounded = (box) => Object.fromEntries(Object.entries(box).map(([side, v]) => [side, Math.round(v * 10) / 10]));
  const hex = (color) => `#${color.match(/[\d.]+/g).slice(0, 3).map((v) => Math.round(Number(v)).toString(16).padStart(2, "0")).join("")}`;
  const all = drawnOnes(".field,.frame");
  const fields = all.map((one) => ({ cls: one.className, color: hex(getComputedStyle(one).backgroundColor), ...boxOf(one) }));
  const fieldOf = (one) => all.indexOf(one.closest(".field,.frame"));

  const parts = drawnOnes("[data-part],.mark.word,.mark.named,li>b");
  const lines = [];
  const walk = document.createTreeWalker(document.querySelector("section"), NodeFilter.SHOW_TEXT);
  for (let node; (node = walk.nextNode()); ) {
    const own = node.parentElement;
    if (!node.data.trim() || !own.getClientRects().length) continue;
    const part = own.closest("[data-part],.mark,li>b");
    const command = Boolean(own.closest("code"));
    const style = getComputedStyle(own);
    const size = parseFloat(style.fontSize);
    pen.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    pen.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    const ink = pen.measureText(node.data.trim());
    const range = document.createRange();
    range.selectNodeContents(node);
    let told = null; // the line that has this text: words that run against it are boxes of their own in it
    for (const box of range.getClientRects()) {
      if (box.width < 0.5) continue;
      const base = box.top + ink.fontBoundingBoxAscent;
      const piece = {
        left: box.left - ink.actualBoundingBoxLeft, right: box.right,
        top: base - ink.actualBoundingBoxAscent, bottom: base + ink.actualBoundingBoxDescent,
      };
      const line = lines.find((one) => one.at === parts.indexOf(part) && Math.abs(one.base - base) < 2);
      if (line) {
        if (line !== told) line.text += node.data;
        told = line;
        for (const side of ["left", "top"]) line[side] = Math.min(line[side], piece[side]);
        for (const side of ["right", "bottom"]) line[side] = Math.max(line[side], piece[side]);
        line.size = Math.max(line.size, size);
        line.command = line.command && command;
        continue;
      }
      const name = part.dataset.part || (part.matches(".mark") ? "name" : "number");
      const look = { size, color: hex(style.color), heavy: Number(style.fontWeight) };
      told = { part: name, at: parts.indexOf(part), text: node.data, command, ...look, base, field: fieldOf(own), ...piece };
      lines.push(told);
    }
  }

  const pictures = drawnOnes(".frame>img,.half>img").map((image) => {
    const box = boxOf(image);
    const style = getComputedStyle(image);
    const [wide, high] = [box.right - box.left, box.bottom - box.top];
    const own = image.naturalWidth / image.naturalHeight;
    const whole = style.objectFit === "contain" || Math.abs(wide / high - own) < 0.02;
    if (style.objectFit === "contain") {
      const [shownWide, shownHigh] = wide / high > own ? [high * own, high] : [wide, wide / own];
      const [x, y] = style.objectPosition.split(" ").map((share) => parseFloat(share) / 100);
      box.left += (wide - shownWide) * x;
      box.top += (high - shownHigh) * y;
      box.right = box.left + shownWide;
      box.bottom = box.top + shownHigh;
    }
    return { src: image.getAttribute("src"), field: fieldOf(image), ...rounded(box), whole };
  });
  const [mark] = drawnOnes(".mark");
  const [sign] = drawnOnes(".sign");
  const kindOf = (one) => (one.matches(".word") ? "name" : one.matches(".mono") ? "ink" : "own");
  const [picture, name] = mark?.matches(".named") ? mark.children : [mark, null];
  const both = name ? { picture: boxOf(picture), name: boxOf(name) } : {};
  return {
    fields, lines, pictures, signs: drawnOnes(".sign").length,
    commands: drawnOnes("code").map((one) => parseFloat(getComputedStyle(one).fontSize)),
    mark: mark ? { kind: kindOf(picture), field: fieldOf(mark), ...boxOf(mark), ...both } : null,
    sign: sign ? { field: fieldOf(sign), ...boxOf(sign) } : null,
  };
}

// ─── what may not happen on any slide ─────────────────────────────────────

const bare = (text) => text.replace(/[\s\u00ad]/g, "");
// A command has .92 of its line's size, and 40 px at least (slides.js).
const COMMANDS = SCALE.map((size) => Math.max(0.92 * size, 40));
const across = (a, b, by = 2) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > by && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > by;

// Whether the lines of one text stand evenly: from the foot of each to the capitals of the next
// the same white, so also above and below a long word with a size of its own. Capitals are .727
// of the test font's size; in another font that tells nothing wrong of lines of one size, which
// all lack the same. An empty line of a poem is more than that.
function uneven(lines) {
  const white = lines.slice(1).map((line, i) => line.base - 0.727 * line.size - lines[i].base);
  return Math.max(...white) - Math.min(...white) > 3;
}

// Everything that is wrong with a slide drawn() gave, as sentences; [] for a right one.
function wrongWith(got) {
  if (got.fault) return [`it does not fit: ${tooMany(got.fault)}`];
  const wrong = [];
  const { lines, fields, pictures, mark, sign, shape, width } = got;
  const words = lines.filter((line) => line.part !== "name");
  for (const line of lines) {
    const say = `"${line.text.trim().slice(0, 24)}"`;
    const { color, ...box } = fields[line.field] || {};
    const base = line.part === "sign" || line.part === "name";
    const round = line.part === "figure" ? 0.035 * line.size : 1; // an 8 is a little deeper than the line it grows out of
    const reads = contrast(line.color, color);
    if (line.left < -1 || line.right > width + 1 || line.top < 0 || line.bottom > got.foot) wrong.push(`${say} is outside the slide`);
    else if (line.left < box.left - 1 || line.right > box.right + 1 || line.top < box.top - 1 || line.bottom > box.bottom + round) {
      wrong.push(`${say} is outside its field`);
    }
    if (line.top < (shape === "9:16" ? 100 : 60)) wrong.push(`${say} is too near the top`);
    if (shape === "9:16" && line.right > width - 173) wrong.push(`${say} is under the buttons at the right`);
    if (reads < (line.size >= 64 ? 3 : 4.5) - 0.005) wrong.push(`${say} has ${reads.toFixed(2)}:1 at ${line.size} px`);
    const step = (line.command ? COMMANDS : SCALE).some((size) => Math.abs(size - line.size) < 0.01);
    if (!step && line.part !== "name") wrong.push(`${say} has ${line.size} px, no size of the scale`);
    if (line.size < 40 && !base) wrong.push(`${say} has ${line.size} px`);
  }
  for (const [at, a] of lines.entries()) {
    const others = lines.slice(at + 1).filter((b) => a.at !== b.at).map((b) => ({ ...b, say: `"${b.text.slice(0, 20)}"` }));
    const logos = mark && mark.kind !== "name" ? [{ ...(mark.picture || mark), say: "the logo" }] : []; // a name is one of the lines
    for (const one of [...others, ...pictures.map((each) => ({ ...each, say: each.src })), ...logos]) {
      if (across(a, one)) wrong.push(`"${a.text.slice(0, 20)}" and ${one.say} lie over each other`);
    }
  }
  for (const at of new Set(lines.map((line) => line.at))) {
    const own = lines.filter((line) => line.at === at);
    const say = own.map(({ text, base, size }) => `"${text.trim().slice(0, 12)}" ${size} px at ${base.toFixed(1)}`).join(", ");
    if (own.length > 2 && !got.slide.quote.some(({ text }) => !text) && uneven(own)) wrong.push(`lines are not even: ${say}`);
  }
  const items = [...got.slide.items, ...got.slide.halves.flatMap((half) => half.items)];
  const asked = [...wordsOf(got.slide).map((part) => part.text), ...items.map((item) => item.numeral ?? ""), got.signText || ""].join("");
  const has = words.map((line) => line.text).join("");
  if ([...bare(has)].sort().join("") !== [...bare(asked)].sort().join("")) wrong.push(`other words than the outline's: ${has} / ${asked}`);
  for (const one of pictures) if (!one.whole && !got.slide.picture?.fill) wrong.push(`${one.src} is cut`);
  if (got.signText && (got.signs !== 1 || !sign)) wrong.push(`${got.signs} signs`);
  if (["cover", "end"].includes(got.slide.kind) && got.brand.logo && !mark) wrong.push("no logo and no name on cover or end");
  if (Boolean(mark) !== got.logo) wrong.push(`it says ${got.logo} of the logo`);
  return wrong;
}

// ─── too many words ───────────────────────────────────────────────────────

const SOME = ["the", "script", "waits", "until", "every", "page", "is", "there", "and", "then", "it", "draws"];
const words = (count) => Array.from({ length: count }, (_, at) => SOME[at % SOME.length]).join(" ");

// A slide without its last `over` words, as a fault says them: of its small words, or of its
// large ones; and how many of these it had.
function shortened(slide, { over }, large) {
  const it = structuredClone(slide);
  const small = [...it.items, ...it.halves.flatMap((half) => [...half.lines, ...half.items]), ...it.lines, ...it.who];
  const parts = large ? [it.large, ...it.quote].filter(Boolean) : small;
  const count = parts.reduce((sum, part) => sum + part.text.split(" ").length, 0);
  let left = over;
  for (const part of [...parts].reverse()) {
    const all = part.text.split(" ");
    const gone = Math.min(left, all.length);
    left -= gone;
    part.text = all.slice(0, all.length - gone).join(" ");
    part.runs = [{ text: part.text }];
  }
  const full = (list) => list.filter((part) => part.text);
  for (const one of [it, ...it.halves]) for (const name of ["items", "lines", "who", "quote"]) if (one[name]) one[name] = full(one[name]);
  return { slide: it, count };
}

module.exports = { words, shortened, SHAPES, BRANDS, PICTURES, FONTS, brand, logo, open, close, slidesOf, drawn, wrongWith };
