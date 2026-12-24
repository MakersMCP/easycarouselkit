"use strict";

// Lays out many made-up carousels, every brand of look-helpers.js with every deck of
// look-decks.js in every shape, light and dark, with and without a sign, and says of each
// slide what may not happen on it. Then slides of 200 words, which have to be refused with a
// number that is true. Started by hand after a change of the look:
//
//   node test/sweep.js [brand,...] [deck,...] [shape,...]
//
// It takes some minutes and is no part of `npm test`, which runs a slice of it (sweep.test.js).

const path = require("node:path");
const { LIB } = require("./helpers");
const { BRANDS, SHAPES, open, close, slidesOf, drawn, wrongWith, words, shortened } = require("./look-helpers");
const { DECKS } = require("./look-decks");
const { tooMany } = require(path.join(LIB, "fit"));

const SIGNS = [null, "@a.handle", "instagram.com/a.very.long.address.of.one"];

// Every set there is: { on, theme, deck, shape, sign }. The signs take turns, so that each
// brand, deck and shape has them all beside the others.
function allSets({ brands = Object.keys(BRANDS), decks = Object.keys(DECKS), shapes = Object.keys(SHAPES) } = {}) {
  const looks = brands.flatMap((on) => ["light", "dark"].map((theme) => ({ on, theme })));
  const sets = looks.flatMap((look) => decks.flatMap((deck) => shapes.map((shape) => ({ ...look, deck, shape }))));
  return sets.map((set, at) => ({ ...set, sign: SIGNS[(at + Math.floor(at / SIGNS.length)) % SIGNS.length] }));
}
const nameOf = ({ on, theme, deck, shape, sign }) => `${on}:${theme} ${deck} ${shape}${sign ? ` ${sign}` : ""}`;

// Draws these sets: { slides, wrong: sentences, refused: sentences, bare: slides without the logo their
// brand has, slowest: ms }.
async function sweep(sets) {
  const told = { slides: 0, wrong: [], refused: [], bare: 0, slowest: 0 };
  for (const set of sets) {
    const { lang, outline } = DECKS[set.deck];
    for (const slide of slidesOf(outline, lang)) {
      const got = await drawn(slide, { ...set, lang });
      const say = `${nameOf(set)} ${slide.number} ${slide.kind}`;
      told.slides++;
      told.slowest = Math.max(told.slowest, got.took);
      if (got.fault) told.refused.push(`${say}: ${tooMany(got.fault)}`);
      else told.wrong.push(...wrongWith(got).map((each) => `${say}: ${each}`));
      if (!got.fault && got.brand.logo && !got.logo) told.bare++;
    }
  }
  return told;
}

// Slides of 200 words, each refused, and drawn once what the fault names is cut. Sentences for
// those that are not.
async function refusals({ brands = Object.keys(BRANDS), shapes = Object.keys(SHAPES) } = {}) {
  const many = words(200);
  const outlines = [
    `# text: We moved one step at a time\n${words(12)}\n\n${many}\n\n${words(9)}\n\n${words(7)}`,
    `# text: ${many}`,
    `# quote:\n> ${many}\nIlse Brandt`,
    `# cover: Bread\n${many}`,
    `# list: What it does\n- ${words(9)}\n- ${words(8)}\n- ${many}\n- ${words(9)}\n- ${words(8)}`,
    `# compare: Then and now\n## Then\n${many}\n## Now\n${words(8)}`,
  ];
  const untrue = [];
  for (const on of brands) {
    for (const shape of shapes) {
      for (const outline of outlines) {
        const say = `${on} ${shape} ${outline.slice(0, 20)}`;
        const got = await drawn(outline, { on, shape });
        if (!got.fault) {
          untrue.push(`${say}: 200 words were held`);
          continue;
        }
        const { slide } = shortened(got.slide, got.fault, ["large", "quote"].includes(got.fault.part));
        const less = await drawn(slide, { on, shape });
        untrue.push(...wrongWith(less).map((each) => `${say}, cut by ${got.fault.over} words: ${each}`));
      }
    }
  }
  return untrue;
}

async function main([brands, decks, shapes]) {
  const list = (text) => (text ? text.split(",") : undefined);
  const chosen = { brands: list(brands), decks: list(decks), shapes: list(shapes) };
  await open();
  const sets = allSets(chosen);
  const { slides, wrong, refused, bare, slowest } = await sweep(sets);
  for (const each of wrong) console.log(`!! ${each}`);
  for (const each of refused) console.log(`   ${each}`);
  const most = `${bare} without the logo, the slowest fit ${Math.round(slowest)} ms`;
  console.log(`${sets.length} carousels, ${slides} slides, ${wrong.length} things wrong, ${refused.length} slides refused, ${most}`);
  const untrue = await refusals(chosen);
  for (const each of untrue) console.log(`!! ${each}`);
  console.log(`${untrue.length} refusals of slides of 200 words that are not true`);
  await close();
  process.exitCode = wrong.length || untrue.length ? 1 : 0;
}

module.exports = { allSets, sweep, refusals };
if (require.main === module) main(process.argv.slice(2));
