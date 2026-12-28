"use strict";

// What the tests of lib/draw.js share: one Chrome, a run that keeps its files in memory,
// slides written as an outline, and a look with a fault planted in the finished slide.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { LIB } = require("./helpers");
const { INTER, png, svg } = require("./kits");
const { launch } = require(path.join(LIB, "chrome"));
const { digest } = require(path.join(LIB, "files"));
const { read } = require(path.join(LIB, "outline"));
const { SHAPES } = require(path.join(LIB, "call"));
const { probeFont } = require(path.join(LIB, "page"));
const { drawSlides, drawPdf, drawSheets } = require(path.join(LIB, "draw"));
const kitLook = { ...require(path.join(LIB, "look")), ...require(path.join(LIB, "slides")), ...require(path.join(LIB, "fit")) };

let browser;
const open = async () => (browser = await launch());
const close = () => browser && browser.close();
const chrome = () => browser;

// The run's folder (contract 5) in memory: `made` is a Map from a name to its bytes.
function memoryRun() {
  const made = new Map();
  const write = (name, bytes) => {
    made.set(name, bytes);
    return { file: name, bytes: bytes.length, sha256: digest(bytes) };
  };
  const later = (name) => {
    const pieces = [];
    return { write: (piece) => pieces.push(piece), end: () => write(name, Buffer.concat(pieces)) };
  };
  return { made, write, read: (name) => made.get(name), open: later };
}

// ─── the job ──────────────────────────────────────────────────────────────

const inter = (family) => ({
  family,
  weight: "100 900",
  style: "normal",
  stretch: null,
  range: null,
  file: "source/fonts/inter.woff2",
  mime: "font/woff2",
  format: "woff2",
  bytes: fs.readFileSync(INTER),
});
const LICENSE = { family: "Inter", license: "SIL OFL 1.1", from: "fonts" };
const mark = (color) => Buffer.from(svg(`<rect width="60" height="20" fill="${color}"/>`, 'width="60" height="20" viewBox="0 0 60 20"'));
const LOGO = {
  files: [
    {
      file: "source/logo.svg",
      mime: "image/svg+xml",
      bytes: mark("#ff4a1c"),
      width: 60,
      height: 20,
      ground: null,
      one: true,
      parts: [[0.28]],
    },
  ],
};
const HOPLA = {
  name: "Hopla",
  ground: "#fff9f5",
  ink: "#1b1210",
  color: "#ff4a1c",
  colors: [],
  theme: null,
  fonts: {
    title: { family: "Inter", weight: 700 },
    body: { family: "Inter", weight: 400, strong: 700 },
    faces: [inter("Inter")],
    licenses: [LICENSE],
    from: "fonts",
  },
};

// Hopla's fonts, and behind them a font made here with every letter there is, all without ink:
// words in any script, on a computer that has no font for them.
const withLetters = (family) => ({
  ...HOPLA.fonts,
  title: { family, weight: 700 },
  body: { family, weight: 400, strong: 700 },
  faces: [
    ...HOPLA.fonts.faces,
    { ...inter(family), file: "source/fonts/letters.ttf", mime: "font/ttf", format: "truetype", bytes: probeFont(family, 1000) },
  ],
});

// A picture as pictures.js hands it over, a PNG of one color; `own` is what the file had
// before the kit made it smaller.
function picture(named, width, height, { own = [width, height], color = [75, 106, 136, 255], ...more } = {}) {
  const hex = `#${color
    .slice(0, 3)
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
  return {
    named,
    file: `source/${named}`,
    type: "png",
    mime: "image/png",
    bytes: png(width, height, color),
    width,
    height,
    own: { sha256: "", width: own[0], height: own[1] },
    edge: hex,
    flat: true,
    clear: false,
    moving: false,
    sides: { top: hex, right: hex, bottom: hex, left: hex },
    ...more,
  };
}

// A job for the slides of an outline, whose faults are faults of the test.
function jobOf(
  outline,
  { brand = {}, logo = LOGO, pictures = [], shape = "4:5", sign = null, pdf = "text", lang = "en", dir = "ltr", places = [] } = {},
) {
  const { slides, faults, name } = read(outline, { lang });
  assert.deepEqual(faults, []);
  const { width, height } = SHAPES.get(shape);
  return {
    run: memoryRun(),
    brand: { ...HOPLA, ...brand },
    logo,
    outline: { slides, name },
    pictures: new Map(pictures.map(([name, one]) => [name, one])),
    set: { for: places, shape, width, height, sign, pdf, lang, dir },
  };
}

const slidesDrawn = (job, look = kitLook) => drawSlides(browser, job, { look });

// The kit's look, but once a slide is laid out this runs in its page, `section` being the
// slide: what a mistake of the look would leave behind.
const planted = (code) => ({
  ...kitLook,
  lay: `async (SCALE, UNITS) => {
    const got = await (${kitLook.lay})(SCALE, UNITS);
    const section = document.querySelector("section");
    ${code};
    return got;
  }`,
});

// ─── reading a PDF of Chrome's ────────────────────────────────────────────

// Its objects by number, with their streams inflated, as text of one byte a letter.
function objectsOf(pdf) {
  const text = pdf.toString("latin1");
  const all = new Map();
  for (const { 1: number, 2: body, index } of text.matchAll(/(?:^|\n)(\d+) 0 obj\n([\s\S]*?)(?:\nendobj|stream\r?\n)/g)) {
    const start = text.indexOf("stream\n", index) + 7;
    const length = /\/Length (\d+)/.exec(body);
    const streamed = length && /\/Filter \/FlateDecode/.test(body);
    all.set(Number(number), {
      body,
      stream: streamed ? zlib.inflateSync(pdf.subarray(start, start + Number(length[1]))).toString("latin1") : "",
    });
  }
  return all;
}

// The text of each page in the order it is written, read by the fonts' own tables, as a
// program that copies it does. No spaces: Chrome leaves gaps between words in their place.
function textOfPdf(pdf) {
  const all = objectsOf(pdf);
  const hex = (code) => Buffer.from(code, "hex").swap16().toString("utf16le");
  // A code has two bytes, and one in a font Chrome writes as drawings, as it does one with
  // PostScript outlines, like Noto Sans CJK.
  const table = (number) => {
    const letters = new Map();
    const { body } = all.get(number);
    letters.digits = /\/Subtype \/Type3\b/.test(body) ? 2 : 4;
    const { stream } = all.get(Number(/\/ToUnicode (\d+)/.exec(body)[1]));
    for (const { 1: rows } of stream.matchAll(/beginbfchar\n([\s\S]*?)endbfchar/g)) {
      for (const [, from, to] of rows.matchAll(/<(\w+)> <(\w+)>/g)) letters.set(parseInt(from, 16), hex(to));
    }
    for (const { 1: rows } of stream.matchAll(/beginbfrange\n([\s\S]*?)endbfrange/g)) {
      for (const [, from, end, to] of rows.matchAll(/<(\w+)> <(\w+)> <(\w+)>/g)) {
        for (let k = parseInt(from, 16); k <= parseInt(end, 16); k++)
          letters.set(k, String.fromCodePoint(hex(to).codePointAt(0) + k - parseInt(from, 16)));
      }
    }
    return letters;
  };
  const pages = [...all.values()].filter(({ body }) => /\/Type \/Page\b/.test(body));
  return pages.map(({ body }) => {
    const fonts = new Map([...body.matchAll(/\/(F\d+) (\d+) 0 R/g)].map(([, name, number]) => [name, table(Number(number))]));
    let font;
    let text = "";
    for (const [, name, shown] of all
      .get(Number(/\/Contents (\d+)/.exec(body)[1]))
      .stream.matchAll(/\/(F\d+) [\d.]+ Tf|(\[[^\]]*\] TJ|<\w+> Tj)/g)) {
      if (name) font = fonts.get(name);
      else
        for (const [, codes] of shown.matchAll(/<(\w+)>/g))
          for (let at = 0; at < codes.length; at += font.digits) text += font.get(parseInt(codes.slice(at, at + font.digits), 16)) ?? "?";
    }
    return text.replace(/\s/g, "");
  });
}

module.exports = {
  HOPLA,
  LOGO,
  chrome,
  close,
  drawPdf,
  drawSheets,
  inter,
  jobOf,
  kitLook,
  mark,
  objectsOf,
  open,
  picture,
  planted,
  slidesDrawn,
  textOfPdf,
  withLetters,
};
