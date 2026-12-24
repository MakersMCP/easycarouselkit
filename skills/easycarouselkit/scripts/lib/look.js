"use strict";

// The look's colors and sizes (design 6): which three flat fields a brand has, the ink
// that reads on each, which of them stands behind a picture, and which file of a logo
// is seen on one. Nothing here knows a page or a slide.
//
// The three fields, by the letters the design uses:
//   C  the brand's color, or its ink where it has no color of its own
//   G  its ground, the color of its pages
//   K  its ink, or a mixture of ink and ground where the ink is taken or is like C
// On a page that was asked to be dark tones of G come in the place of the ink.

const { rgb, luminance, contrast, mix, isDark, BLACK, WHITE, READS } = require("./color");

// Every size of letters on a slide, in pixels, each about an eighth larger than the last.
// One scale for all of them, as two sizes that are nearly alike look like a mistake.
const SCALE = [
  33, 40, 45, 51, 57, 64, 72, 81, 91, 103, 115, 130, 146, 164, 185, 208, 234, 263, 296, 333, 375, 421, 474, 533, 600, 675, 760,
];

// How far apart two colors have to look, measured by apart().
const SEEN = 0.07; //  a brand's color nearer than this to its ground is no color of its own
const EDGE = 0.12; //  a picture whose side is nearer than this to its field runs into it
const ALIKE = 0.16; // a color and an ink nearer than this would make one field of two

const NEARLY = 4.1; //   a color that has this contrast is moved until it has READS
const TINT = 0.86; //    how much of the ground is in the field that stands in for a taken ink
const DEEP = 0.72; //    and in the second tone of a dark page
const LOGO_SEEN = 3; //  the contrast every part of a logo has on its field, WCAG's for signs
const LOGO_PALE = 1.5; // what a part of a many-colored one given by hand has at the least
const LOGO_GONE = 1.2; // under this nobody sees it, whatever ground its brand is said to have
const LINES = 2.4; //    what a drawing needs on a dark field, for its thin lines to be seen
const PALE = 0.85; //    the lightness from which a color of little chroma is a tint

// A color in OKLab, in which equal distances look equally large (Björn Ottosson, 2020).
function oklab(color) {
  const [red, green, blue] = rgb(color).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const middle = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * long + 0.793617785 * middle - 0.0040720468 * short,
    1.9779984951 * long - 2.428592205 * middle + 0.4505937099 * short,
    0.0259040371 * long + 0.7827717662 * middle - 0.808675766 * short,
  ];
}

// How far apart two colors look: 0 the same, 1 black and white. And how far by their hue alone.
function between(a, b) {
  const other = oklab(b);
  return oklab(a).map((v, i) => v - other[i]);
}
const apart = (a, b) => Math.hypot(...between(a, b));
const byHue = (a, b) => Math.hypot(...between(a, b).slice(1));

// Whether two colors are seen as two. Near black that distance tells of more than an eye does,
// so two dark ones have to differ in contrast or in hue as well.
const bothDark = (a, b) => isDark(a) && isDark(b);
const told = (a, b, far = SEEN) =>
  apart(a, b) > far && (!bothDark(a, b) || contrast(a, b) >= LOGO_GONE || byHue(a, b) > SEEN);

// Whether a picture's side stands out from a field. The lines of a see-through one are all there is
// of it, so on a dark field they need more.
const shows = (field, side, clear) => (clear && isDark(field) ? contrast(field, side) >= LINES : told(field, side, EDGE));

// Whether a color is a pale tint, as the bands of a light page are.
function pale(color) {
  const [light, ...hue] = oklab(color);
  return light > PALE && Math.hypot(...hue) < 0.08;
}

// The brand with its ground and its ink as the theme that was asked for has them: they
// change places where the brand's own page is the other one. `home` stays the brand's own
// ground, on which its logo is known to be seen.
function turned(brand) {
  const turn = Boolean(brand.theme) && (brand.theme === "dark") !== isDark(brand.ground);
  return { ...brand, ...(turn ? { ground: brand.ink, ink: brand.ground } : {}), home: brand.home || brand.ground };
}

// The better of two inks on a color, the first where both read alike.
const better = (color, one, other) => (contrast(color, other) > contrast(color, one) ? other : one);

// The brand's color, moved until small words read on it, where it takes a few hundredths
// that nobody sees: a color with NEARLY enough contrast goes toward the ink that is not
// used on it. One with less stays as it is and carries large words alone.
function carrying(color, ground, ink) {
  const words = better(color, ground, ink);
  if (contrast(color, words) < NEARLY) return color;
  const away = words === ground ? ink : ground;
  for (let hundredths = 0; hundredths < 100; hundredths++) {
    const moved = mix(color, away, hundredths / 100);
    if (contrast(moved, words) >= READS) return moved;
  }
  return color;
}

// Whether a brand's color is no field of its own, as it can hardly be told from the page.
const unused = ({ color, ground }) => Boolean(color) && !told(color, ground);

// A tone of a dark page that stands there in place of the light ink, as somebody who asked for a
// dark carousel got a white cover, or a white quote in it. It is lighter than the page, or darker
// where small words would not read on a lighter one. Near black, where a darker one is no other, it
// is as light as the words allow.
function toneOf({ ground, ink }, share) {
  const lighter = mix(ink, ground, share);
  if (contrast(lighter, ink) >= READS) return lighter;
  const darker = mix("#000000", ground, 2 * share - 1);
  if (told(darker, ground)) return darker;
  for (let hundredths = Math.ceil(share * 100); hundredths < 100; hundredths++) {
    const tone = mix(ink, ground, hundredths / 100);
    if (contrast(tone, ink) >= READS) return tone;
  }
  return ground;
}

// The fields of a brand, and what the slides ask of them:
//   front, strip            under the large words of a cover and an end, and at their foot
//   said, saidAlone         under what somebody said, and where nothing is below it
//   lit                     two light fields of a page that was asked to be dark, for pictures
//                           that no dark one shows; else null
//   ink(field)              the color of the words on it
//   carries(field)          whether small words read there too
//   below(field)            the field a figure on this one grows out of: its ink, or the page
//                           where that would be a light field on a page asked to be dark, or
//                           a color that is none of the brand's
//   behind(fields, sides, clear)  the first of these fields that a picture with these sides
//                           stands out from, else the one that comes nearest to it. A
//                           see-through one (`clear`) gets a light one where no dark one shows it
function fieldsOf(brand) {
  const G = brand.ground;
  const color = brand.color && !unused(brand) ? carrying(brand.color, G, brand.ink) : null;
  const tones = brand.theme === "dark" && isDark(G) ? [TINT, DEEP].map((share) => toneOf(brand, share)) : null;
  const C = color || (tones ? tones[0] : brand.ink);
  const other = !color || apart(brand.ink, color) < ALIKE ? mix(brand.ink, G, TINT) : brand.ink;
  const K = tones ? tones.find((tone) => told(tone, C)) || G : other;
  // On a dark page without a color the words that count stand on that page, as it was asked for,
  // and a tone is the second field. So does a quote that is all there is.
  const bare = Boolean(tones) && !color;
  // A light page in a ground by hand has that ground under what was said too, and no tone of it.
  const asked = Boolean(brand.asked) && !color;
  const lit = tones && [brand.ink, mix(G, brand.ink, TINT)];
  // Where neither the page nor the ink reads, as white and slate on a strong orange, black or white does.
  const own = (field) => better(field, G, brand.ink);
  const ink = (field) => (contrast(field, own(field)) >= LOGO_SEEN ? own(field) : better(field, BLACK, WHITE));
  const carries = (field) => contrast(field, ink(field)) >= READS;
  // Where a sign stands: the first field that carries small words, else the one that comes nearest to it.
  const signed = [C, K, G].find(carries) || [C, K, G].sort((a, b) => contrast(b, ink(b)) - contrast(a, ink(a)))[0];
  const below = (field) => (tones || ink(field) !== own(field) ? G : ink(field));
  function behind(fields, sides, clear = false) {
    const all = clear && tones ? [...fields, tones[1], lit[0]] : fields;
    const measure = clear && tones ? contrast : apart;
    const nearest = (field) => Math.min(...sides.map((side) => measure(field, side)));
    return all.find((field) => sides.every((side) => shows(field, side, clear))) || [...all].sort((a, b) => nearest(b) - nearest(a))[0];
  }
  return {
    C, K, G, front: bare ? G : C, strip: bare ? C : G, said: bare || asked ? G : K, saidAlone: tones || asked ? G : K, lit, signed, ink, carries, below, behind,
  };
}

// How well a logo is seen on a ground: of each of its parts the quarter that stands out
// most, and of these the weakest, as a part that melts into the ground is missing however
// well the others are seen. `parts` holds luminances, as lib/pictures.js measures them.
function seenOn(file, ground) {
  const under = luminance(ground);
  const against = (light) => (Math.max(light, under) + 0.05) / (Math.min(light, under) + 0.05);
  return Math.min(...file.parts.map((lights) => lights.map(against).sort((a, b) => b - a)[Math.floor(lights.length / 4)]));
}

// Which file of a logo stands on a field: { file, own, faint }. `own` says that it is seen there
// in its own colors; where none is, the first one stands there in the field's ink, or the name
// does (slides.js). It is seen where it has LOGO_SEEN, or, as a brand's logo can have a pale
// part, what it has on its own page: `file.ground`, else `home`, the brand's. A logo given by
// hand has no page known (`home` is null), and a white one was put on a white slide for want
// of it. One of one color is then asked for LOGO_SEEN, as it can stand in ink; one of many
// cannot, and is asked for LOGO_PALE. `faint` says of such a one that misses that by a pale part:
// another part is seen well and none is gone, so it may stand there as it is before it is left
// off, as a person asked for it (fit.js).
function logoOn(files, field, home) {
  const enough = (file) => {
    const page = file.ground || home;
    if (!page) return file.one ? LOGO_SEEN : LOGO_PALE;
    const there = seenOn(file, page);
    return there < LOGO_GONE ? LOGO_SEEN : Math.min(LOGO_SEEN, there);
  };
  const own = files.find((file) => seenOn(file, field) >= enough(file) - 0.01);
  const file = own || files[0];
  const byHand = !file.ground && !home;
  const well = () => file.parts.some((part) => seenOn({ parts: [part] }, field) >= LOGO_SEEN);
  return { file, own: Boolean(own), faint: !own && byHand && !file.one && seenOn(file, field) >= LOGO_GONE && well() };
}

module.exports = { SCALE, turned, fieldsOf, unused, pale, apart, shows, logoOn };
