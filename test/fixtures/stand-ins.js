"use strict";

// Loaded with --require before the kit: stands in for the files that read the
// words and draw them, so that a run goes through all its steps, its folder, its
// hidden folder and its report, in a moment and without a browser. What a run
// does with what these give back is the kit's own (easycarouselkit.js and
// folder.js), and each gives back the shapes the real ones do.
//
//   STAND_IN_HOLD=<file>  the run stops in the middle of its work, once it has
//                         written a slide: it makes <file> and goes on when
//                         <file>.go is there
//   STAND_IN_CHILD=<file> what stands in for Chrome is a process that would go on
//                         for two minutes, its number in <file>
//
// In the outline FAULT is a word that does not fit, as drawing tells it, and BREAK
// one the drawing fails at.

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const lib = (name) => require(path.join(__dirname, "../../skills/easycarouselkit/scripts/lib", name));
const { fault, refusal } = lib("faults");
const { HOLD, CHILD } = { HOLD: process.env.STAND_IN_HOLD, CHILD: process.env.STAND_IN_CHILD };

const part = (line, text) => ({ line, text, runs: [{ text }] });
function read(text) {
  const slides = [];
  const faults = [];
  for (const [at, line] of text.split("\n").entries()) {
    if (line.startsWith("# ")) slides.push({ number: slides.length + 1, line: at + 1, kind: slides.length ? "text" : "cover", written: false, large: part(at + 1, line.slice(2)), above: null, lines: [], items: [], ordered: false, before: null, figure: null, unit: null, quote: [], who: [], picture: null, halves: [] });
    else if (line && slides.length) slides.at(-1).lines.push(part(at + 1, line));
    else if (line) faults.push(fault("stands before the first slide", { line: at + 1 }));
  }
  return { slides, faults, notes: [], lang: "en", dir: "ltr", name: slides.length ? slides[0].large.text : "" };
}
Object.assign(lib("outline"), { read });

Object.assign(lib("brand"), {
  readBrand({ brand }) {
    if (brand !== null && !fs.existsSync(brand)) throw refusal(`There is no folder "${brand}"`);
    return { name: "Acme", ground: "#ffffff", ink: "#111111", color: null, colors: [], theme: null, fonts: { title: { family: "system-ui", weight: 700 }, body: { family: "system-ui", weight: 500, strong: 700 }, from: "system", wanted: null, faces: [], licenses: [] }, logo: null, logoFile: null, notes: [], keep: brand === null ? [] : [{ file: "source/brand/brand.json", bytes: Buffer.from("{}") }] };
  },
});
Object.assign(lib("pictures"), {
  findPictures: () => ({ faults: [], notes: [], files: new Map() }),
  preparePictures: async () => ({ pictures: new Map(), logo: null, faults: [], notes: [], keep: [] }),
});

Object.assign(lib("chrome"), {
  chromeReady: async () => {},
  async launch() {
    let child = null;
    if (CHILD) {
      child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 120000)"], { stdio: "ignore" });
      lib("running").track(child);
      fs.writeFileSync(CHILD, String(child.pid));
    }
    return { version: "Stand-in 1.0", close: async () => void (child && child.kill()) };
  },
});

// Two minutes at most, so that none stays behind a test that ended early.
const there = async (file) => {
  const began = Date.now();
  while (!fs.existsSync(file) && Date.now() - began < 120000) await new Promise((resolve) => setTimeout(resolve, 10));
};
Object.assign(lib("draw"), {
  async drawSlides(browser, { run, outline }) {
    const slides = [];
    const faults = [];
    for (const { number, kind, line, large } of outline.slides) {
      if (large.text.includes("FAULT")) faults.push(fault("does not fit", { slide: number, line, kind }));
      slides.push({ number, kind, ...run.write(`${String(number).padStart(2, "0")}.png`, `slide ${large.text}`), lines: [], jpg: null, pictures: [], fonts: [] });
      if (HOLD && number === 1) {
        fs.writeFileSync(HOLD, "");
        await there(`${HOLD}.go`);
      }
      if (large.text.includes("BREAK")) throw new Error("the drawing broke");
    }
    return { slides, faults, notes: [], look: {} };
  },
  async drawPdf(browser, { run }) {
    const pdf = run.open("carousel.pdf");
    for (const piece of ["one ", "two"]) pdf.write(Buffer.from(piece));
    return { ...pdf.end(), pages: 1 };
  },
  drawSheets: async (browser, { run }) => [run.write("sheet.jpg", "sheet")],
});

Object.assign(lib("report"), {
  programOf: () => "easycarouselkit",
  facts: ({ drawn, files, version, given }) => ({ kit: "easycarouselkit", version, call: given, slides: drawn.slides, files }),
  carouselMarkdown: (facts, told) => `# ${told.dir}\n`,
  summary: (facts, told) => `${facts.slides.length} slides in ${told.dir}${told.next ? `, next ${told.next}` : ""}`,
});
