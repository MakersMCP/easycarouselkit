"use strict";

// What each place of `for` takes, read on 2026-12-24 on the pages named beside each
// number. They are for one post with several pictures, or, on LinkedIn, one document.
// Where a place has one number for its app and one for programs, the stricter one
// stands, as nobody here knows how a carousel gets there; where it writes "8 MB"
// without saying of which kind, the smaller one. What no page of the place says is null
// and stays so: a number somebody guessed is worse than none.
//
//   slides   the fewest and the most pictures of such a post, or pages of a document
//   bytes    the most of one picture; `pdf` the same of a document
//   formats  what it takes as pictures
//   shapes   width by height, the tallest and the widest it shows whole
//   alt      the most characters of the words for people who do not see the picture
//   post     how to post slides there, and `tall` what is said besides of slides taller than 4:5
//   card     how to post a single card there, which is one picture on every place
//   free     pixels at each edge that the place's own signs cover, by one vendor's
//            measure, as no place tells it: at 1080 wide

const { note } = require("./faults");
const { grouped, list, count } = require("./text");

const READ = "2026-12-24";
const MB = 1000000;
const VENDOR = "aicarousels.com/blog/carousel-sizes";

const PLACES = new Map([
  ["instagram", {
    name: "Instagram",
    slides: { least: null, most: 20 },
    bytes: 8 * MB,
    pdf: null,
    formats: ["jpeg"],
    shapes: { tallest: 3 / 4, widest: 1.91 },
    alt: 1000,
    free: { top: 65, bottom: 65, left: 65, right: 65 },
    sources: {
      slides: "help.instagram.com/269314186824048",
      bytes: "developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media",
      formats: "developers.facebook.com/docs/instagram-platform/content-publishing",
      shapes: "help.instagram.com/1631821640426723",
      alt: "developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media",
      free: VENDOR,
    },
    post: "Instagram: choose the pictures in their order; all are cropped to the shape of the first. A program that posts through Instagram's API has to turn them into JPEG. The words for people who do not see a picture are written for each one before posting.",
    tall: "These slides are taller than 4:5, the tallest it takes from a program.",
    card: "Instagram: post the picture. A program that posts through Instagram's API has to turn it into JPEG. The words for people who do not see it are written before posting.",
    tallCard: "This picture is taller than 4:5, the tallest it takes from a program.",
  }],
  ["linkedin", {
    name: "LinkedIn",
    slides: { least: null, most: 300 },
    bytes: 5 * MB,
    pdf: 100 * MB,
    formats: ["pdf"],
    shapes: { tallest: null, widest: null },
    alt: null,
    free: { top: 135, bottom: 65, left: 65, right: 65 },
    sources: {
      slides: "linkedin.com/help/linkedin/answer/97459",
      bytes: "linkedin.com/help/linkedin/answer/100983",
      pdf: "linkedin.com/help/linkedin/answer/97459",
      formats: "linkedin.com/help/linkedin/answer/97459",
      free: VENDOR,
    },
    post: "LinkedIn: post the PDF as a document, which is shown as slides; several pictures would become a collage. It asks for a title and cannot be changed once it is posted, and readers can download it. LinkedIn's own guide advises fewer than 10 pages.",
    card: "LinkedIn: post the picture.",
  }],
  ["tiktok", {
    name: "TikTok",
    slides: { least: null, most: 35 },
    bytes: 20 * MB,
    pdf: null,
    formats: ["jpeg", "webp"],
    shapes: { tallest: 9 / 16, widest: null },
    alt: null,
    free: { top: 154, bottom: 422, left: 65, right: 173 },
    sources: {
      slides: "developers.tiktok.com/doc/content-posting-api-reference-photo-post",
      bytes: "developers.tiktok.com/doc/content-posting-api-media-requirements",
      formats: "developers.tiktok.com/doc/content-posting-api-media-requirements",
      shapes: VENDOR,
      free: VENDOR,
    },
    post: "TikTok: post the files in jpg/, as it takes no PNG. The words for people who do not see a picture can be written in its phone app alone.",
    card: "TikTok: post the file in jpg/, as it takes no PNG. The words for people who do not see it can be written in its phone app alone.",
  }],
  ["x", {
    name: "X",
    slides: { least: null, most: 20 },
    bytes: 5 * MB,
    pdf: null,
    formats: ["jpeg", "png", "gif", "webp"],
    shapes: { tallest: 3 / 4, widest: 2 },
    alt: 1000,
    free: null,
    sources: {
      slides: "docs.x.com/x-api/media/quickstart/best-practices",
      bytes: "docs.x.com/x-api/media/quickstart/best-practices",
      formats: "docs.x.com/x-api/media/quickstart/best-practices",
      shapes: VENDOR,
      // Read in a search engine's copy, as the page itself asks for a sign-in.
      alt: "help.x.com",
    },
    post: "X: several pictures are a row to swipe on an iPhone and on the web, and were still a grid on Android in September 2026. It takes more than 4 pictures since 2026-11-12.",
    card: "X: post the picture.",
  }],
  ["threads", {
    name: "Threads",
    slides: { least: 2, most: 20 },
    bytes: 8 * MB,
    pdf: null,
    formats: ["jpeg", "png"],
    shapes: { tallest: null, widest: 10 },
    alt: 1000,
    free: null,
    sources: {
      slides: "developers.facebook.com/docs/threads/overview",
      bytes: "developers.facebook.com/docs/threads/overview",
      formats: "developers.facebook.com/docs/threads/overview",
      shapes: "developers.facebook.com/docs/threads/overview",
      alt: "developers.facebook.com/docs/threads/overview",
    },
    post: "Threads: choose the pictures in their order.",
    card: "Threads: post the picture.",
  }],
  ["facebook", {
    name: "Facebook",
    slides: { least: null, most: null },
    bytes: 10 * MB,
    pdf: null,
    formats: ["jpeg", "png"],
    shapes: { tallest: null, widest: null },
    alt: null,
    free: null,
    sources: {
      bytes: "developers.facebook.com/docs/graph-api/reference/page/photos",
      formats: "developers.facebook.com/docs/graph-api/reference/page/photos",
    },
    post: "Facebook: it does not publish how many pictures one post takes, so look at the post before it goes out.",
    card: "Facebook: post the picture.",
  }],
  ["bluesky", {
    name: "Bluesky",
    slides: { least: null, most: 10 },
    bytes: 2 * MB,
    pdf: null,
    formats: null,
    shapes: { tallest: null, widest: null },
    alt: 2000,
    free: null,
    sources: {
      slides: "github.com/bluesky-social/bsky",
      bytes: "github.com/bluesky-social/bsky, lexicons/app/bsky/embed/gallery.json",
      alt: "github.com/bluesky-social/bsky",
    },
    post: "Bluesky: its own app takes 10 pictures; an app that still writes the older kind of post takes 4.",
    card: "Bluesky: post the picture.",
  }],
]);

// Whether a place gets the pictures themselves: LinkedIn gets several slides as the PDF, and a
// single card as its picture.
const getsPictures = (name, slides) => name !== "linkedin" || slides === 1;

// The places that get a slide as JPEG, by the bytes its PNG has: one that takes no PNG in
// its own app, and one that takes none as large.
const jpegFor = (names, bytes, slides) => names.filter(
  (name) => name === "tiktok" || (getsPictures(name, slides) && bytes > PLACES.get(name).bytes),
);
const wantsJpeg = (names, bytes, slides) => jpegFor(names, bytes, slides).length > 0;

// More slides than a place takes, as one sentence, or "". The answer has it in its
// first line, as nothing else about a carousel matters there.
function tooMany(names, slides) {
  const over = names.map((name) => PLACES.get(name)).filter((place) => place.slides.most !== null && slides > place.slides.most);
  if (!over.length) return "";
  const them = over.map((place, i) => `${place.name} takes ${place.slides.most}${i ? "" : " in one post"}`);
  return `${list(them)}, and these are ${slides}: take some out, or make two carousels of them.`;
}

const size = (bytes) => (bytes < MB ? `${grouped(Math.ceil(bytes / 1000))} KB` : `${(Math.ceil(bytes / (MB / 10)) / 10).toFixed(1).replace(/\.0$/, "")} MB`);
const FEW = 3;
const some = (texts, more) => list([...texts.slice(0, FEW), ...(texts.length > FEW ? [more(texts.length - FEW)] : [])]);
const named = (over) => some(over.map((one) => `${one.file} has ${size(one.bytes)}`), (rest) => `${rest} more are too large as well`);

// The PNGs with more bytes than a place takes, for all places that take PNGs in one
// sentence, and the files that go there in their place. TikTok has the JPEGs.
function largePngs(places, files, jpgs) {
  const pngs = files.filter(({ file }) => file.endsWith(".png"));
  const strict = places.filter(({ key, bytes }) => key !== "tiktok" && getsPictures(key, pngs.length) && pngs.some((one) => one.bytes > bytes));
  if (!strict.length) return "";
  const bound = Math.min(...strict.map(({ bytes }) => bytes));
  const over = pngs.filter((one) => one.bytes > bound);
  const takes = list(strict.map(({ name, bytes }, i) => `${name}${i ? "" : " takes"} ${size(bytes)}${i ? "" : " a picture"}`));
  const same = over.map(({ file }) => jpgs.find((jpg) => jpg.file === `jpg/${file.replace(/png$/, "jpg")}`));
  const smaller = same.every((jpg) => jpg && jpg.bytes <= bound);
  const instead = smaller ? `post ${some(same.map(({ file }) => file), (rest) => `${rest} more`)} there, the same as JPEG` : "use a smaller picture there";
  return `${named(over)}, and ${takes}; ${instead}.`;
}

// What a place does not take of a carousel that is made, or shows otherwise than
// somebody who gave its name would think: { slides: how many, width, height, files:
// [{ file, bytes }] of the slides and the PDF, pdf: its name or null }.
function checked(names, { slides, width, height, files, pdf }) {
  const notes = [];
  const say = (words) => words && notes.push(note("places", words));
  say(tooMany(names, slides));
  const places = names.map((name) => ({ key: name, ...PLACES.get(name) }));

  const large = (theirs, bound) => theirs.filter((one) => one.bytes > bound);
  const jpgs = files.filter(({ file }) => file.startsWith("jpg/"));
  say(largePngs(places, files, jpgs));
  const { bytes: jpgMost } = PLACES.get("tiktok");
  if (names.includes("tiktok") && large(jpgs, jpgMost).length) say(
    `${named(large(jpgs, jpgMost))}, and TikTok takes ${size(jpgMost)} a picture; use a smaller picture there.`,
  );
  const { pdf: pdfMost } = PLACES.get("linkedin");
  const document = files.filter(({ file }) => file === pdf);
  if (names.includes("linkedin") && slides > 1 && large(document, pdfMost).length) say(
    `${named(document)}, and LinkedIn takes ${size(pdfMost)}; use fewer or smaller pictures in the slides.`,
  );

  const ratio = width / height;
  const sized = `${slides === 1 ? "a picture" : "slides"} of ${width} x ${height}`;
  const cropped = places.filter(({ key, shapes }) => key !== "tiktok" && shapes.tallest !== null && ratio < shapes.tallest - 0.001);
  if (cropped.length) say(
    `${list(cropped.map(({ name }) => name))} ${cropped.length === 1 ? "crops" : "crop"} ${sized}, which ${slides === 1 ? "is" : "are"} taller than 3:4; "shape": "4:5" is shown whole.`,
  );
  if (names.includes("tiktok") && ratio > 9 / 16 + 0.001) say(
    `TikTok puts bars above and below ${sized}; "shape": "9:16" fills its screen.`,
  );
  if (names.includes("linkedin") && !pdf && slides > 1) say(
    `LinkedIn shows ${count(slides, "picture")} as a collage and only a PDF as slides; leave "pdf" out, and the run makes one.`,
  );
  return notes;
}

// How to post so many slides of this size at a place, as CAROUSEL.md says it.
function howToPost(name, { slides, width, height }) {
  const { post, tall, card, tallCard } = PLACES.get(name);
  const [words, besides] = slides === 1 ? [card, tallCard] : [post, tall];
  return besides && width / height < 4 / 5 - 0.001 ? `${words} ${besides}` : words;
}

module.exports = { PLACES, READ, howToPost, jpegFor, wantsJpeg, tooMany, checked };
