"use strict";

// The table of the places and what a run says about them.

const test = require("node:test");
const assert = require("node:assert/strict");
const lib = (name) => require(`../skills/easycarouselkit/scripts/lib/${name}`);
const { howToPost, PLACES, READ, jpegFor, wantsJpeg, tooMany, checked } = lib("places");
const { PLACE_NAMES, SHAPES } = lib("call");

test("the table has the places the call takes, in their order, all with the same members, and a page for each number", () => {
  assert.deepEqual([...PLACES.keys()], PLACE_NAMES);
  assert.match(READ, /^\d{4}-\d\d-\d\d$/);
  for (const [key, place] of PLACES) {
    const members = ["name", "slides", "bytes", "pdf", "formats", "shapes", "alt", "free", "sources", "post"];
    assert.deepEqual(Object.keys(place), [...members, ...(key === "instagram" ? ["tall", "card", "tallCard"] : ["card"])], key);
    const known = {
      slides: place.slides.most, bytes: place.bytes, pdf: place.pdf, formats: place.formats,
      shapes: place.shapes.tallest || place.shapes.widest, alt: place.alt, free: place.free,
    };
    for (const [name, value] of Object.entries(known)) assert.equal(Boolean(place.sources[name]), value !== null, `${key}: ${name}`);
    for (const source of Object.values(place.sources)) assert.match(source, /^[a-z.-]+\.(?:com|co)(?:\/\S+)?(?:, \S+)?$/, key);
    assert.match(place.post, new RegExp(`^${place.name}: .+\\.$`));
  }
});

test("the numbers are those that were read", () => {
  const row = ({ slides, bytes, pdf, alt }) => [slides.most, bytes, pdf, alt];
  assert.deepEqual(Object.fromEntries([...PLACES].map(([key, place]) => [key, row(place)])), {
    instagram: [20, 8e6, null, 1000],
    linkedin: [300, 5e6, 100e6, null],
    tiktok: [35, 20e6, null, null],
    x: [20, 5e6, null, 1000],
    threads: [20, 8e6, null, 1000],
    facebook: [null, 10e6, null, null],
    bluesky: [10, 2e6, null, 2000],
  });
});

test("a slide is made as JPEG too for TikTok, which takes no PNG, and for a place its PNG is too large for", () => {
  assert.deepEqual(PLACE_NAMES.filter((name) => wantsJpeg([name])), ["tiktok"]);
  assert.equal(wantsJpeg([]), false);
  assert.equal(wantsJpeg(["x", "tiktok"], 1000), true);
  assert.deepEqual(jpegFor(["instagram", "bluesky", "x"], 2e6), []);
  assert.deepEqual(jpegFor(["instagram", "bluesky", "x"], 2e6 + 1), ["bluesky"]);
  assert.deepEqual(jpegFor(["instagram", "bluesky", "x"], 6e6), ["bluesky", "x"]);
  // LinkedIn gets the PDF of several slides, and a single card as its picture.
  assert.equal(wantsJpeg(["linkedin"], 9e6, 2), false);
  assert.deepEqual([wantsJpeg(["linkedin"], 5e6, 1), wantsJpeg(["linkedin"], 5e6 + 1, 1)], [false, true]);
});

const run = (names, more = {}) => {
  const slides = more.slides || 2;
  const { width, height } = SHAPES.get(more.shape || "4:5");
  const png = more.png || 90000;
  const files = [
    ...Array.from({ length: slides }, (_, i) => ({ file: `0${i + 1}.png`, bytes: png })),
    ...(more.jpg ? Array.from({ length: slides }, (_, i) => ({ file: `jpg/0${i + 1}.jpg`, bytes: more.jpg })) : []),
    { file: "carousel.pdf", bytes: more.pdf || 90000 },
  ];
  return checked(names, { slides, width, height, files, pdf: more.none ? null : "carousel.pdf" }).map(({ about, words }) => {
    assert.equal(about, "places");
    return words;
  });
};

test("nothing is said about a carousel each place takes, nor where no place was named", () => {
  assert.deepEqual(run([], { slides: 9, png: 9e9 }), []);
  assert.deepEqual(run(PLACE_NAMES.filter((name) => name !== "tiktok")), []);
  assert.deepEqual(run(["tiktok"], { shape: "9:16", jpg: 90000 }), []);
  // Facebook publishes no number, so none is said.
  assert.equal(tooMany(["facebook", "linkedin", "tiktok"], 35), "");
});

test("more slides than a place takes are said for all such places in one sentence", () => {
  assert.equal(tooMany(["bluesky"], 10), "");
  assert.equal(tooMany(["bluesky"], 11), "Bluesky takes 10 in one post, and these are 11: take some out, or make two carousels of them.");
  assert.equal(
    tooMany(["instagram", "x", "bluesky", "tiktok"], 21),
    "Instagram takes 20 in one post, X takes 20 and Bluesky takes 10, and these are 21: take some out, or make two carousels of them.",
  );
  assert.deepEqual(run(["bluesky"], { slides: 11 }), [tooMany(["bluesky"], 11)]);
});

test("a file over a place's bytes is said with its size, the PNGs of all places in one sentence", () => {
  assert.deepEqual(run(["x"], { png: 5e6 }), []);
  assert.deepEqual(run(["x", "bluesky", "facebook"], { png: 5000001, jpg: 1e6 }), [
    "01.png has 5.1 MB and 02.png has 5.1 MB, and X takes 5 MB a picture and Bluesky 2 MB; post jpg/01.jpg and jpg/02.jpg there, the same as JPEG.",
  ]);
  assert.deepEqual(run(["bluesky"], { png: 3e6, slides: 5, jpg: 9000 }), [
    "01.png has 3 MB, 02.png has 3 MB, 03.png has 3 MB and 2 more are too large as well, and Bluesky takes 2 MB a picture; " +
      "post jpg/01.jpg, jpg/02.jpg, jpg/03.jpg and 2 more there, the same as JPEG.",
  ]);
  // A JPEG no smaller than the bound is no way out.
  assert.match(run(["bluesky"], { png: 3e6, slides: 1, jpg: 2.1e6 })[0], /; use a smaller picture there\.$/);
  assert.deepEqual(run(["linkedin"], { png: 9e9, pdf: 100e6 }), []);
  assert.deepEqual(
    run(["linkedin"], { pdf: 120e6 }), ["carousel.pdf has 120 MB, and LinkedIn takes 100 MB; use fewer or smaller pictures in the slides."],
  );
  assert.deepEqual(
    run(["tiktok"], { shape: "9:16", png: 9e9, jpg: 21e6 }),
    ["jpg/01.jpg has 21 MB and jpg/02.jpg has 21 MB, and TikTok takes 20 MB a picture; use a smaller picture there."],
  );
});

test("a shape a place crops or puts bars on is said, and so is LinkedIn without a PDF", () => {
  assert.deepEqual(
    run(["instagram", "x", "linkedin"], { shape: "9:16" }),
    ['Instagram and X crop slides of 1080 x 1920, which are taller than 3:4; "shape": "4:5" is shown whole.'],
  );
  assert.deepEqual(
    run(["tiktok"], { shape: "1:1" }), ['TikTok puts bars above and below slides of 1080 x 1080; "shape": "9:16" fills its screen.'],
  );
  assert.deepEqual(
    run(["linkedin"], { none: true }),
    ['LinkedIn shows 2 pictures as a collage and only a PDF as slides; leave "pdf" out, and the run makes one.'],
  );
  assert.deepEqual(run(["linkedin"], { none: true, slides: 1 }), []);
});

test("Instagram's bound for programs is told of slides that are taller, and of no others", () => {
  const of = (width, height, name = "instagram") => howToPost(name, { slides: 2, width, height });
  assert.match(of(1080, 1920), / These slides are taller than 4:5, the tallest it takes from a program\.$/);
  for (const height of [1350, 1080]) assert.doesNotMatch(of(1080, height), /4:5/);
  assert.equal(of(1080, 1920, "tiktok"), PLACES.get("tiktok").post);
});

test("a single card is posted as one picture: no place speaks of slides, of swiping, of a PDF or of an order", () => {
  const several = /slide|swip|PDF|document|collage|order|first|pictures|carousel|each/i;
  for (const [shape, { width, height }] of SHAPES) for (const name of PLACE_NAMES) {
    const words = howToPost(name, { slides: 1, width, height });
    assert.match(words, new RegExp(`^${PLACES.get(name).name}: post the (?:picture|file in jpg/)[.,](?: .*\\.)?$`), `${name} at ${shape}`);
    assert.doesNotMatch(words, several, `${name} at ${shape}`);
    assert.equal(/taller than 4:5/.test(words), name === "instagram" && shape === "9:16", `${name} at ${shape}`);
  }
  for (const shape of SHAPES.keys()) for (const words of run(PLACE_NAMES, { slides: 1, shape, jpg: 9000, pdf: 120e6 })) {
    assert.doesNotMatch(words, several, shape);
  }
  assert.deepEqual(run(["instagram"], { slides: 1, shape: "9:16" }), [
    'Instagram crops a picture of 1080 x 1920, which is taller than 3:4; "shape": "4:5" is shown whole.',
  ]);
  assert.deepEqual(run(["linkedin"], { slides: 1, png: 5.2e6, jpg: 1e6 }), [
    "01.png has 5.2 MB, and LinkedIn takes 5 MB a picture; post jpg/01.jpg there, the same as JPEG.",
  ]);
});
