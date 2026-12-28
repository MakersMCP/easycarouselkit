"use strict";

// One slide as HTML, by the look "Fields" (design 6): one straight seam divides a slide
// into flat fields of color that reach its edges. The large words stand on the seam, the
// small ones hang from it, and its height tells the kind of slide before a word is read.
//
//   slide(slide, brand, set, picture)   { html: the <section> of one slide, notes }
//   css                                 the one style sheet of all of them
//
// slide    a Slide of outline.js, as it is
// brand    a Brand of brand.js, turned by look.js, with five members more: `stand`, the CSS
//          names of the fonts behind its own, the computer's among them; `titled` and `named`,
//          those in titles and in the brand's name, where they are others; `mono`, those for
//          commands; `logo`, each of its files with `src`, its name beside the page
// set      { shape: "4:5", width: 1080, height: 1350, sign: "@acme" | null, card, lang, dir };
//          `card`: this slide is the only one
// picture  gives for a name of the outline the Prepared of pictures.js, with `src`
//
// This file says what may stand where and how large it may be. It does not know how wide a
// word is: lib/fit.js finds the seam, the sizes and the breaks in the page, from what stands
// here in data-plans, data-fit, data-mark, data-least and data-sizes.
//
//   data-plans  [{ cls, seams, under, strip, cost }]: arrangements of the fields, the first that
//               holds the words is taken, but of those with a `cost` the best. `seams` are the
//               heights the seam may have, the first liked best; `under`: those it may have where
//               a wide logo has a row of its own below the words of a cover; `strip`: a picture
//               gives up a strip at its foot for the sign
//   data-fit    a text's bounds, see `bounds` below
//   data-other  the field and the ink that take the place of this one, which carries large
//               words alone, before a slide is refused

const { note } = require("./faults");
const { fieldsOf, shows, logoOn } = require("./look");
const { partedSigns } = require("./stand");

const STEP = 90; //      seams are counted in it: a slide is 12 wide, and 15 high at 4:5
const COVERED = 422; //  what TikTok lays over the foot of a 9:16 slide
const STRIP = 135; //    what a picture gives up for the sign: a step and a half

const BRIEF = 24; //     so many letters are a line or two at any size, so they may be larger
const STATEMENT = 90; // with more letters a large line without others is a text
const READ_AT = 64; //   the least size on a field that does not carry small words (3:1)

// ─── words as HTML ────────────────────────────────────────────────────────

const escaped = (text) => String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const data = (name, value) => `data-${name}="${escaped(JSON.stringify(value))}"`;

function runHtml(run) {
  if (run.break) return "<br>";
  const text = escaped(run.text);
  if (run.command) return `<code>${text}</code>`;
  if (run.struck) return `<s>${text}</s>`;
  return run.heavier ? `<b>${text}</b>` : text;
}
const partHtml = (part) => part.runs.map(runHtml).join("");

// The letters of some parts together, a soft hyphen being none. Null stands for a part
// that is not there.
const letters = (...parts) => parts.flat().filter(Boolean).map((part) => part.text).join(" ").replace(/\u00ad/g, "").length;

// The name of who said a thing is heavier: all before the first comma of any script.
function named(part) {
  const [, name, rest] = (part.runs.length === 1 && part.text.match(/^([^,،、，]+)(.*)$/s)) || [];
  return name ? { ...part, runs: [{ text: name, heavier: true }, { text: rest }] } : part;
}

// The more of a slide's words are small, the more their size counts against that of the
// large ones: a long text gets the room, a short one does not. [large, small]
function weights(large, small) {
  const forSmall = 0.6 + letters(small) / (letters(large) + letters(small));
  return [2 - forSmall, forSmall];
}

// The most a size may be for this many equal texts, from one on; more have the last.
const forCount = (sizes, count) => sizes[Math.min(sizes.length, count) - 1];

// A font's family in CSS. A general name such as system-ui stands without quotes, any other
// as a string of CSS, whatever its letters are. The computer's own font has its place in
// `stand`, as another can go before it (accents.js).
function family(name, stand = "") {
  const escaped = (sign) => `\\${sign.codePointAt(0).toString(16)} `;
  const own = /^[a-z-]+$/.test(name) ? name : `'${name.replace(/[^\p{L}\p{N} ._-]/gu, escaped)}'`;
  const [signs, others] = partedSigns(stand);
  return [signs, stand && name === "system-ui" ? "" : own, others, "sans-serif"].filter(Boolean).join(", ");
}

// ─── what the kinds of slides are made of ─────────────────────────────────

// Everything a kind asks for, bound to one slide: its colors, its heights, its words, its
// foot, and page(), which each of them ends with.
function partsOf(slide, brand, set, picture) {
  const { width: W, height: H } = set;
  const tall = set.shape === "9:16";
  const { C, K, G, front: page1, strip: strip1, said, saidAlone, lit, signed, ink, carries, below, behind } = fieldsOf(brand);
  // A logo of many colors that the page shows and its tone does not keeps the page as its strip.
  const files = brand.logo?.files || [];
  const home = brand.logoFile ? null : brand.home || G;
  const shown = (color) => files.some((file) => file.one) || logoOn(files, color, home).own;
  const lone = page1 === G && files.length > 0 && !shown(strip1) && shown(G);
  const [front, strip] = lone ? [strip1, G] : [page1, strip1];
  // The field below the words where it is not the ground: where a sign has to stand, in
  // small letters, it has to carry them.
  const S = set.sign ? signed : C;

  // Heights in steps, counted from the foot of what is seen, or from the top.
  const seenHeight = H - (tall ? COVERED : 0);
  const up = (...steps) => steps.map((v) => seenHeight - v * STEP);
  const down = (...steps) => steps.map((v) => v * STEP);

  // data-other: the ground and ink of a field that carries large words alone, should the words
  // not fit otherwise.
  function field(cls, color, html) {
    const other = carries(color) ? "" : data("other", [K, ink(K)]);
    return `<div class="field ${cls}" style="--field:${color};--ink:${ink(color)}" ${other}>${html}</div>`;
  }

  // What fit.js may choose from for one text, or for some that share a size:
  //   role      what shares one size and one distance where two halves are fitted together
  //   min, max  sizes of the scale
  //   whole     the largest where the slide is one field after all, as its strip went (fit.js)
  //   lines     the most of each text
  //   weight    how much its size counts against that of the others
  //   pull      how much its size counts against good breaks
  //   under     [role, n]: at most n times as large as the text of that role
  //   gap       from one text to the next, in their size, the least and the most
  function bounds(color, asked) {
    const min = carries(color) ? asked.min : Math.max(READ_AT, asked.min);
    return data("fit", { weight: 1, pull: 1, gap: [0, 0], ...asked, min, max: Math.max(min, asked.max) });
  }
  function large(color, part, asked, role = "large", tag = "h2") {
    if (!part) return "";
    return `<${tag} class="large" data-part="${role}" ${bounds(color, { role, min: 51, lines: 6, ...asked })}>${partHtml(part)}</${tag}>`;
  }
  function small(color, parts, asked, role = "line", cls = "") {
    if (!parts.length) return "";
    const texts = parts.map((part) => `<p data-part="${role}">${partHtml(part)}</p>`).join("");
    return `<div class="group ${cls}" ${bounds(color, { role, min: 40, lines: 4, gap: [1, 1.3], ...asked })}>${texts}</div>`;
  }
  // Items with one size and one edge. `indent` is the place of their numbers and a space, in
  // their size: .6 for a digit, which is as wide as one gets, and .75 for the dot of air.
  function list(color, items, asked, cls = "") {
    const numbered = items.some((item) => item.number !== null);
    const digits = Math.max(...items.map((item) => [...(item.numeral ?? "")].length));
    const indent = numbered ? 0.75 + 0.6 * digits : 0;
    const tag = numbered ? "ol" : "ul";
    const number = (item) => (numbered ? `<b>${escaped(item.numeral ?? "")}</b>` : "");
    const each = items.map((item) => `<li>${number(item)}<span data-part="item">${partHtml(item)}</span></li>`).join("");
    return `<${tag} class="group items ${cls}" style="--indent:${indent}em" ` +
      `${bounds(color, { role: "item", min: 40, lines: 2, gap: [1, 1.7], ...asked, indent })}>${each}</${tag}>`;
  }

  // The logo in its own colors where it is seen on the field, else in the field's ink, else
  // the brand's name in words, which never stands beside a sign: two names in one line say
  // the same twice. Whether a logo may stand in one ink fit.js sees from its pixels, and one
  // that may not and is `faint` keeps its colors there. The area of its ink is the same for
  // every brand, as a wide one looks larger than a round one of its height; `lowWide` is the
  // least height of one with letters in it. A brand's own logo that is a sign alone (`bare`) has the
  // name beside it on a cover, an end and a card, as a site's header has the two: they are one
  // element, whose name goes again where there is no room for it (fit.js).
  function mark(color, big) {
    const word = brand.name && !set.sign ? { name: brand.name, size: big || !carries(color) ? 64 : 40 } : null;
    if (!files.length) return word ? `<div class="mark word" style="font-size:${word.size}px">${escaped(brand.name)}</div>` : "";
    const { file, own, faint } = logoOn(files, color, home);
    const size = big ? { area: 11500, low: 44, high: 116, wide: 520 } : { area: 2900, low: 28, high: 60, wide: 420 };
    const asked = data("mark", { src: file.src, word, many: !file.one, faint, ...size, lowWide: 44 });
    const drawn = (cls, more) => (own ? `<img class="${cls}" src="${escaped(file.src)}" alt="" ${more}>` : `<i class="${cls} mono" ${more}></i>`);
    if (!word || !file.bare || brand.logoFile || !(big || set.card)) return drawn("mark", asked);
    const least = data("least", carries(color) ? 40 : READ_AT);
    return `<div class="mark named" ${asked}>${drawn("logo", "")}<span class="word" dir="auto" ${least}>${escaped(brand.name)}</span></div>`;
  }
  function sign(big) {
    if (!set.sign) return "";
    return `<div class="sign" dir="auto" data-part="sign" ${data("sizes", big ? [40, 33] : [33])}>${escaped(set.sign)}</div>`;
  }
  // The sign and the logo in one line at the foot of a field, below its words.
  function row(color, big = false) {
    const inside = sign(big) + mark(color, big);
    return inside ? `<div class="row">${inside}</div>` : "";
  }
  // The field at the foot of a slide, or null where nothing stands in it, as an empty strip is
  // decoration. It is a strip of one row where it holds the logo and one thing beside it, else
  // its words hang from the seam and the sign and the logo stand below them.
  function foot(color, words, big = false) {
    const strip = !words || !set.sign;
    const inside = strip ? (words || sign(big)) + mark(color, big) : words + row(color, big);
    return inside ? { strip, html: field(strip ? "low strip" : "low", color, inside) } : null;
  }

  // The variables of the style sheet that come from the brand.
  function variables() {
    const { title, body } = brand.fonts;
    const all = {
      ground: G, strip: `${STRIP}px`,
      title: family(title.family, brand.titled || brand.stand), "title-weight": title.weight,
      "title-stretch": title.stretch || "100%", "title-space": title.space || "0",
      name: family(title.family, brand.named || brand.stand),
      body: family(body.family, brand.stand), "body-weight": body.weight, strong: body.strong, mono: brand.mono || "monospace",
    };
    return Object.entries(all).map(([name, value]) => `--${name}:${value}`).join(";");
  }
  // The whole slide. `over`: the large line is at least so many times as large as the words
  // below it. `strip`: the color of the strip a picture gives up for the sign.
  function page(plans, html, { over = 1, strip = null } = {}) {
    const fields = `<div class="fields" ${data("plans", plans)} data-over="${over}">${html}</div>`;
    const base = strip ? field("base strip", strip, sign(false) + mark(strip, false)) : "";
    const style = `width:${W}px;height:${H}px;${variables()}`;
    return `<section class="slide ${slide.kind} ${tall ? "tall" : ""}" lang="${escaped(set.lang)}" dir="${set.dir || "ltr"}" ` +
      `style="${escaped(style)}">${fields}${base}</section>`;
  }
  // A slide of one field.
  const whole = (color, html) => page([{ cls: "one", seams: [H] }], field("up", color, html));

  return {
    slide, brand, set, picture, W, H, seenHeight, up, down, C, K, G, S, lone, front, strip, said, saidAlone, lit, ink, carries, below, behind,
    field, large, small, list, mark, row, foot, page, whole, ...wordsOf(slide),
  };
}

// The large words of a slide and its lines. An outline may leave the large ones out: then the
// first line takes their place, but not in a text or a list, where the lines are equal.
function wordsOf({ kind, large, lines }) {
  const lead = !large && ["cover", "picture", "end"].includes(kind) && lines.length > 0;
  const words = lead ? lines[0] : large;
  return { words, lines: lead ? lines.slice(1) : lines, brief: letters(words) <= BRIEF };
}

// ─── the eight kinds ──────────────────────────────────────────────────────

// The large line on the brand's color, or on the page itself where that was asked to be dark and
// there is no color. Its lines are a strip beside the large logo, or above a very wide one; with a
// sign, which needs the strip's row, they stand above both. Its size counts 1.15 times, as this is
// the slide that is seen small in a feed.
function cover({ front, strip, words, lines, small, large, foot, field, page, whole, up }) {
  const base = foot(strip, small(strip, lines, { max: 57, lines: 3, gap: [0.8, 1.1] }), true);
  const title = (max) => large(front, words, { max, whole: 421, lines: 7, pull: 1.15 }, "large", "h1");
  if (!base) return whole(front, title(421));
  const heights = base.strip ? { seams: up(3, 4), under: up(4, 3, 5) } : { seams: up(5, 4.5, 4, 5.5) };
  return page([{ cls: "", ...heights }], field("up", front, title(333)) + base.html);
}

// The large line on the same field as a cover's. An address is what the last slide is for: it is
// the largest of the lines, and one beside it never larger.
function end({ front, strip, words, lines, brief, small, large, foot, row, field, page, whole, up }) {
  const isAddress = (part) => /^\S*[./@]\S*$/.test(part.text);
  const address = (part) => small(strip, [part], { max: 91, lines: 2 }, "address");
  const beside = (part) => small(strip, [part], { max: 51, lines: 3, weight: 0.6, under: ["address", 1] });
  const mixed = new Set(lines.map(isAddress)).size > 1;
  const below = mixed
    ? lines.map((part) => (isAddress(part) ? address(part) : beside(part))).join("")
    : small(strip, lines, { max: lines.length > 1 ? 72 : 91, lines: 2 });
  const base = below ? { html: field("low", strip, below + row(strip, true)) } : foot(strip, "", true);
  const title = (max) => large(front, words, { max, whole: 421, lines: 7, pull: 1.15 }, "large", "h1");
  if (!base) return whole(front, title(421));
  return page([{ cls: "", seams: below ? up(6, 5, 7) : up(3) }], field("up", front, title(below && !brief ? 263 : 333)) + base.html);
}

// The large line on the ground, its lines on the brand's color.
function text(parts) {
  const { slide, G, S, words, lines, brief, large, small, foot, row, field, page, whole, up, notes } = parts;
  if (!words) return equals(parts, lines.length, (asked) => small(G, lines, { ...asked, lines: 6 }, "line", loud(lines)), "");
  if (!lines.length) {
    const count = letters(words);
    if (count > STATEMENT) {
      const said = `Slide ${slide.number} has ${count} letters in its large line and nothing under it: `
        + "a short large line, with the rest as lines below it, is read sooner.";
      notes.push(note("words", said, { slide: slide.number }));
    }
    const base = foot(S, "");
    const title = large(G, words, { max: 421, min: 57, lines: 8 });
    return base ? page([{ cls: "", seams: up(2) }], field("up", G, title) + base.html) : whole(G, title);
  }
  const [forLarge, forSmall] = weights(words, lines);
  return page(
    [{ cls: "", seams: up(6, 5, 4, 7, 8, 9, 10) }],
    field("up", G, large(G, words, { max: brief ? 296 : 208, min: 57, weight: forLarge })) +
      field("low", S, small(S, lines, { max: forCount([81, 72, 64], lines.length), weight: forSmall }) + row(S)),
    { over: 1.25 },
  );
}

// Lines or items without a large line are the large words themselves, equal to each other,
// as nothing in the outline says that one of them leads. `html` makes them with the bounds
// it is given; `below` stands under the seam.
function equals({ G, S, foot, field, page, whole, up }, count, html, below) {
  const group = html({ max: forCount([333, 185, 146, 115, 103, 91, 81], count), gap: [1, 1.4] });
  const base = foot(S, below);
  if (!base) return whole(G, group);
  const seams = !below ? up(2) : base.strip ? up(3, 4) : up(4, 3, 5);
  return page([{ cls: "", seams }], field("up", G, group) + base.html);
}
// Such words have the title's font where they are few enough to be read in it.
const loud = (parts) => (letters(parts) <= STATEMENT ? "loud" : "");

// The title on the brand's color, the items on the ground. A line before the items belongs to
// the title, one after them ends the slide and never outgrows them.
function list(parts) {
  const { slide, C, G, S, seenHeight, words, lines, large, small, row, field, page, down } = parts;
  const { items, above } = slide;
  const count = items.length;
  const after = (color) => small(color, lines, { max: 57, lines: 2, weight: 0.4, under: ["item", 1] }, "line", "strong");
  if (!words && !above) return equals(parts, count, (asked) => parts.list(G, items, asked, loud(items)), after(S));
  const [forLarge, forSmall] = weights(words || above, items);
  const title = words
    ? large(C, words, { max: count > 3 ? 130 : 185, lines: 4, weight: forLarge })
      + small(C, above ? [above] : [], { max: 57, lines: 2, weight: 0.4 }, "above")
    : large(C, above, { max: 91, lines: 3, weight: 0.6 }, "above");
  const largest = forCount([164, 130, 103, 91, 81, 72, 64], count);
  const all = parts.list(G, items, { max: largest, weight: forSmall, gap: [1, lines.length ? 1.4 : 1.7] });
  // Two steps are left to the items at the least, which the square is too low for at 6.5.
  const seams = down(4.5, 5, 4, 5.5, 6, 6.5, 3.5).filter((seam) => seam < seenHeight - 2 * STEP);
  return page([{ cls: "", seams }], field("up", C, title) + field("low", G, all + after(G) + row(G)), { over: 1.25 });
}

// The figure in the color of the field below, so that it can grow out of it and be one shape
// with what explains it. Where that field has another color (look.js) it keeps its distance, as its
// round signs would be cut off flat. Without a figure the whole large line stands in its place, and
// one short line counts as what the figure counts.
function number({ slide, C, ink, below: fieldBelow, words, lines, large, small, row, field, page, up }) {
  const below = fieldBelow(C);
  const figure = slide.figure || words;
  const spoken = !slide.figure && /\s/.test(figure.text);
  const short = !slide.unit && lines.length === 1 && letters(lines[0]) <= 14;
  const [unit, rest] = short ? [lines[0], []] : [slide.unit, lines];
  const asked = { max: spoken ? 421 : 760, min: spoken ? 64 : 115, lines: spoken ? 4 : 1, grows: ink(C) === below && !/\p{L}/u.test(figure.text) };
  const before = large(C, slide.before, { max: 130, min: 57, lines: 1, weight: 0.3 }, "before", "div");
  return page(
    [{ cls: "", seams: up(6, 7, 8, 9, 10) }],
    field("up", C, before + large(C, figure, asked, "figure", "h2")) +
      field("low", below, large(below, unit, { max: rest.length ? 146 : 263, min: 57, lines: 2, weight: 0.5 }, "unit", "div") +
        small(below, rest, { max: 72, lines: 5, gap: [0.8, 1] }) + row(below)),
  );
}

// The words that were said on the ink, or on a page that was asked to be dark, and who said them on
// the brand's color.
function quote({ slide, C, G, said: under, saidAlone, carries, words, lines, large, small, foot, field, page, whole, up }) {
  const color = carries(C) ? C : G;
  const who = [...slide.who, ...lines];
  const base = foot(color, small(color, who.map((part, at) => (at ? part : named(part))), { max: 51, lines: 3, gap: [0.7, 0.9] }, "who"));
  const said = {
    text: slide.quote.map((part) => part.text).join("\n"),
    runs: slide.quote.flatMap((part, at) => (at ? [{ break: true }, ...part.runs] : part.runs)),
  };
  const ground = base ? under : saidAlone;
  const all = large(ground, words || slide.above, { max: 72, min: 45, lines: 2, weight: 0.3 }, words ? "large" : "above") +
    large(ground, said, { max: letters(said) <= BRIEF ? 333 : 115, lines: 10 }, "quote", "blockquote");
  if (!base) return whole(ground, all);
  const seams = !who.length ? up(2) : base.strip ? up(3, 4) : up(4, 3.5, 4.5);
  return page([{ cls: "", seams }], field("up", ground, all) + base.html);
}

// ─── pictures ─────────────────────────────────────────────────────────────

// A picture as the look uses it, `sides` being the mean color of each of its four. One that
// could not be prepared is an empty box of 4:3, so that the words of its slide can be judged
// all the same and all faults are told in one answer.
function lookAt({ picture, G }, asked) {
  const found = picture(asked.name) || { src: "", width: 1600, height: 1200, edge: G, clear: false };
  const { edge } = found;
  return { ...found, sides: found.sides || { top: edge, right: edge, bottom: edge, left: edge } };
}
// Whether a see-through picture is its lines alone, and not a window or a phone with round corners.
const inLines = ({ clear, solid }) => clear && !(solid > 0.5);
const imageHtml = ({ src }) => (src ? `<img src="${escaped(src)}" alt="">` : "");

// One picture, never cut unless "fill" was written, always at an edge of the slide.
function picture(parts) {
  const { slide, set, W, H, seenHeight, C, K, G, S, lone, lit, ink, behind, words, lines, brief } = parts;
  const { large, small, mark, row, field, page, up, down } = parts;
  const shown = lookAt(parts, slide.picture);
  const { fill } = slide.picture;
  const { top, right, bottom, left } = shown.sides;
  const all = [top, right, bottom, left];
  const order = lone ? [G, S, K] : [S, K, G];
  const signed = Boolean(set.sign);
  // --most-wide and --most-high: a small one is drawn at most at twice its own size, but an .svg,
  // which has no pixels, as large as there is room: an icon of 24 by 24 was a speck.
  const [mostWide, mostHigh] = shown.type === "svg" ? [W, H] : [2 * shown.width, 2 * shown.height];
  const box = (cls, color, more = "") =>
    `<div class="frame ${cls}" style="--field:${color};--ink:${ink(color)};--most-wide:${mostWide}px;`
      + `--most-high:${mostHigh}px">${imageHtml(shown)}${more}</div>`;
  const below = (color, max) => large(color, words, { max, lines: 5 }) + small(color, lines, { max: 57 }) + row(color);
  const alone = (cls, color) => page([{ cls: "one", seams: [H], strip: signed }], box(cls, color), { strip: signed && color });

  // See-through, or so small that it would blur: it stands on the seam at the start, as large
  // words do, on a field it stands out from on all sides. Alone, it has the sign on that field too.
  if (shown.clear || (2 * shown.width < W && shown.type !== "svg" && !fill)) {
    const around = behind([G, K, words ? C : S], all, inLines(shown));
    if (lit?.includes(around)) parts.onLight.push(slide.picture.name);
    if (!words) return alone("whole little", around);
    const under = behind([S, K, G].filter((color) => color !== around), [around]);
    const plan = { cls: "over", seams: up(5, 4.5, 4, 5.5, 6, 6.5, 7) };
    return page([plan], box("object", around) + field("low", under, below(under, brief ? 208 : 115)));
  }
  if (!words) return fill ? alone("", behind(order, [bottom])) : alone("whole", behind(order, all));

  // Over the seam: cut to half the slide at the least where that was asked for, or in its own
  // height where that leaves the words four steps.
  const under = behind(order, [bottom]);
  const wide = shown.width / shown.height;
  const high = W / wide;
  if (fill) {
    const seams = up(5, 4.5, 5.5, 6, 6.5, 4).filter((seam) => seam >= seenHeight / 2);
    return page([{ cls: "over", seams }], box("", under) + field("low", under, below(under, 103)));
  }
  if (high <= seenHeight - 4 * STEP) {
    return page([{ cls: "over", seams: [Math.round(high)] }], box("", under) + field("low", under, below(under, brief ? 333 : 208)));
  }

  // Upright: in full height beside the words, where it leaves them a column; else on the lower
  // edge below them.
  const slim = H * wide < W * 0.62;
  const color = behind(order, slim ? [left, right] : [top, left, right]);
  const beside = { cls: "beside", seams: [H] };
  const stand = { cls: "stand", seams: down(4, 4.5, 5, 3.5, 5.5, 3), strip: signed };
  const plans = slim ? [beside, ...(signed ? [{ ...beside, strip: true }] : []), stand] : [stand];
  const corner = `<div class="corner">${mark(color, false)}</div>`;
  return page(plans, field("up side", color, below(color, 130)) + box("", color, corner), { strip: signed && color });
}

// ─── comparisons ──────────────────────────────────────────────────────────

const compare = (parts) => (parts.slide.halves.every((half) => half.picture) ? twoPictures(parts) : twoTexts(parts));

// Two fields and one seam. The slide's large line is a small title above the first head, and
// the two heads are the largest words. Where that makes them small, the halves stand side by
// side below the title. Both have the same bounds and the same roles, so fit.js gives them one
// size and one distance: a comparison is fair when only the words differ.
function twoTexts({ slide, set, G, S, seenHeight, words, large, small, list: items, row, field, page, down }) {
  const linesOf = (half) => (half.items.length ? half.items : half.lines);
  const most = Math.max(0, ...slide.halves.map((half) => letters(...linesOf(half))));
  // A price or a word under each head may be large; many letters need their lines apart.
  const asked = { max: most <= 14 ? 130 : 64, lines: 3, weight: 1.2, gap: most > 40 ? [1.05, 1.3] : [0.8, 1.1], under: ["head", 0.6] };
  function half(one, color, last) {
    const title = last ? "" : large(G, words, { max: 64, min: 40, lines: 2, weight: 0.4, under: ["head", 0.7] });
    const head = large(color, one.head, { max: 263, lines: 2, weight: 1.4, even: true }, "head", "h3");
    const under = one.items.length ? items(color, one.items, asked) : small(color, one.lines, asked);
    return field(`half ${last ? "low last" : "up"}`, color, title + head + under + (last ? row(color) : ""));
  }
  const middle = seenHeight / STEP / 2;
  const signed = Boolean(set.sign);
  const columns = { cls: "columns", seams: down(3, 2.5, 3.5, 4), cost: 0.3 };
  const two = { cls: "two", seams: down(...[0, 0.5, -0.5, 1, -1, 1.5].map((off) => middle + off)), cost: 0 };
  const plans = [two, columns, ...(signed ? [{ ...columns, strip: true }] : [])];
  // The empty field is the title's in the plan of columns, into which fit.js moves it.
  return page(plans, field("up head", G, "") + half(slide.halves[0], G, false) + half(slide.halves[1], S, true), { strip: signed && S });
}

// Three fields, the title above. Upright pictures stand side by side, others one below the
// other beside their words.
function twoPictures(parts) {
  const { slide, set, C, K, G, S, lit, words, large, small, field, page, down } = parts;
  const both = slide.halves.map((half) => lookAt(parts, half.picture));
  const upright = both.every((one) => one.width < one.height);
  const signed = Boolean(set.sign);
  // The first order of fields in which no picture melts into its own. On a dark page a light field
  // is taken only for a see-through one that no dark field shows.
  const orders = [[S, G, K], [G, K, C], [K, G, C], [G, C, K], [S, K, G]];
  if (lit) orders.push([K, lit[0], G], [K, G, lit[0]], [G, lit[0], K], [G, K, lit[0]], [G, lit[0], C], [G, C, lit[0]], [G, ...lit]);
  const met = ({ sides }) => (upright ? [sides.top, sides.left, sides.right] : [sides.top, sides.bottom, sides.left]);
  const free = (color, one) => (inLines(one) || !lit?.includes(color)) && met(one).every((side) => shows(color, side, inLines(one)));
  const [above, ...fields] = orders.find(([, first, second]) => free(first, both[0]) && free(second, both[1])) || orders[0];
  parts.onLight.push(...slide.halves.filter((_, at) => lit?.includes(fields[at])).map(({ picture: { name } }) => name));

  const top = large(above, words, { max: 115, lines: 3, weight: 0.6 });
  function half(one, at) {
    const color = fields[at];
    const own = large(color, one.head, { max: 64, min: 45, lines: 2, weight: 0.5, even: true }, "head", "h3") +
      small(color, one.items.length ? one.items : one.lines, { max: 51, lines: 3, weight: 1.3, gap: [0.8, 1.1] });
    const cls = `half ${upright ? "upright" : "wide"} ${at ? "last" : ""}`;
    return field(cls, color, (upright ? own : `<div>${own}</div>`) + imageHtml(both[at]));
  }
  const plan = { cls: `${upright ? "pair" : "three"}${top ? "" : " bare"}`, seams: top ? down(3.5, 4, 3, 4.5, 5) : [0], strip: signed };
  return page([plan], (top ? field("up", above, top) : "") + slide.halves.map(half).join(""), { strip: signed && above });
}

const KINDS = { cover, text, list, number, quote, picture, compare, end };

// A slide as HTML, with what there is to say about its words, the colors of its fields, and the
// names of the pictures that stand on a light one of a page asked to be dark.
function slide(one, brand, set, picture) {
  const [notes, onLight] = [[], []];
  const html = KINDS[one.kind]({ ...partsOf(one, brand, set, picture), notes, onLight });
  return { html, notes, onLight, fields: [...html.matchAll(/--field:(#\w{6})/g)].map(([, color]) => color) };
}

// ─── the style sheet ──────────────────────────────────────────────────────

// Where things stand. The variables, those of the brand aside:
//   --air            from the seam to the words, above and below it
//   --start, --end   the margins; `start` is left, in Arabic right
//   --covered        what a place lays over the foot of the slide: nothing may stand there
//   --top            from here on words may stand
//   --foot           what is covered below the last field, 0 where a strip stands under it
//   --field, --ink   a field's color and that of its words
//   --seam, --full   set by lib/fit.js: the height of the seam, and that of all fields
// Letters are measured from the height of a capital to the line they stand on (text-box),
// so that every distance is one from ink to ink. That takes Chrome 133 or later.
const css = `
.slide{--top:126px;--covered:0px;--foot:var(--covered);--air:80px;--start:80px;--end:80px;
  position:relative;box-sizing:border-box;overflow:hidden;font-family:var(--body);font-weight:var(--body-weight);background:var(--ground)}
.slide.tight{--air:64px;--start:64px;--end:64px}
/* 9:16 is TikTok's: its buttons stand at the right, whatever the words' direction. */
.slide.tall{--top:162px;--covered:422px}
.tall[dir=ltr]{--end:189px}
.tall[dir=rtl]{--start:189px}
/* Japanese breaks where Chrome's own phrases end. */
.slide:lang(ja){word-break:auto-phrase}

/* The fields: rows on both sides of the seam. */
.fields{position:absolute;inset:0;display:grid;grid-template-rows:var(--seam) minmax(0,1fr);grid-template-columns:minmax(0,1fr)}
.fields.one{grid-template-rows:minmax(0,1fr)}
.field{position:relative;box-sizing:border-box;min-width:0;min-height:0;display:flex;flex-direction:column;
  background:var(--field);color:var(--ink);padding-inline:var(--start) var(--end)}
.field>*{flex:none}
.up{justify-content:flex-end;padding-top:var(--top);padding-bottom:var(--air)}
.fields.one .up{padding-bottom:calc(var(--foot) + var(--air))}
.low{justify-content:flex-start;padding-top:var(--air);padding-bottom:calc(var(--foot) + var(--air))}
.strip{flex-direction:row;align-items:center;justify-content:space-between;gap:56px;padding-block:58px calc(var(--foot) + 58px)}
/* The strip a picture gives up for the sign, drawn where the plan asks for it (.based). */
.base{position:absolute;inset:auto 0 0;height:calc(var(--strip) + var(--foot));padding-block:0 var(--foot)}
.slide:not(.based)>.base{display:none}
.based .fields{--foot:0px;bottom:calc(var(--strip) + var(--covered))}

/* Words: large ones, and groups of small ones that share a size. fit.js breaks the lines. */
.large{margin:0;font-family:var(--title);font-weight:var(--title-weight);font-stretch:var(--title-stretch);word-spacing:var(--title-space)}
.large,.group p,.group span{text-box:trim-both cap alphabetic;white-space:nowrap}
.group{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
.group p{margin:0}
.large+.group,.large+.large,.group+.group{margin-top:calc(var(--air) - 14px)}
.items:has(+.group){margin-bottom:auto}
.items+.group{margin-top:calc(var(--air) + 20px)}
.loud p,.loud span{
  font-family:var(--title);font-weight:var(--title-weight);font-stretch:var(--title-stretch);word-spacing:var(--title-space)}
.strong{font-weight:var(--strong)}
li{display:flex;align-items:baseline}
li>span{flex:none}
li>b{flex:none;width:var(--indent);font-family:var(--title);font-weight:var(--title-weight);text-box:trim-both cap alphabetic}
b{font-weight:var(--strong)}
code{font-family:var(--mono);font-size:max(.92em,40px)}
/* A heavier part in a large line makes the rest of it thin. */
.large:has(b){font-weight:var(--body-weight)}
.large b{font-weight:var(--title-weight)}
s{text-decoration-thickness:.07em}
.large s{font-weight:var(--body-weight)}
.line{position:relative}
.line.hyphen::after{content:"-"}

/* The logo and the sign, in one line at a field's foot. */
.mark{display:block;flex:none;color:var(--ink)}
.mono{background:var(--ink)}
.named{display:flex;align-items:center}
.named>*{display:block;flex:none}
.word{
  font-family:var(--name);font-weight:var(--title-weight);font-stretch:var(--title-stretch);
  white-space:nowrap;text-box:trim-both cap alphabetic}
.sign{flex:none;font-weight:var(--strong);line-height:1.27;white-space:nowrap;text-box:trim-both cap alphabetic}
.row{
  position:absolute;bottom:calc(var(--foot) + var(--air));inset-inline:var(--start) var(--end);
  display:flex;align-items:center;justify-content:space-between}
.row>.mark,.strip>.mark{margin-inline-start:auto}
:is(.cover,.end) .strip>.mark:only-child{margin-inline-start:0}
.strip.under{flex-direction:column;align-items:stretch;gap:54px}
.based .fields .row{display:none}
.stack{flex-direction:column-reverse;align-items:flex-start;justify-content:center;gap:40px}
.stack>.mark{margin-inline-start:0}

/* A picture that fills its field, one that is shown whole, one that is small, and one that
   stands on the seam as large words do. */
.frame{position:relative;background:var(--field);min-width:0;min-height:0;overflow:hidden}
.frame img{display:block;width:100%;height:100%;object-fit:cover}
.frame.whole{padding-bottom:var(--foot)}
.frame.whole img{object-fit:contain}
.frame.little{display:grid;grid-template-rows:minmax(0,1fr);place-items:center;padding:var(--top) 80px calc(var(--foot) + 80px)}
.based .frame.little{align-items:end;padding-bottom:0}
.frame.little img{max-width:var(--most-wide);max-height:var(--most-high)}
.frame.object{display:flex;align-items:flex-end;padding:var(--top) var(--end) 0 var(--start)}
.frame.object img{object-fit:contain;object-position:0 100%;max-width:var(--most-wide);max-height:var(--most-high)}
[dir=rtl] .frame.object img{object-position:100% 100%}
.corner{display:none;position:absolute;bottom:calc(var(--foot) + var(--air));inset-inline-start:var(--start)}

/* An upright picture in full height beside its words, or on the lower edge below them. */
.fields.beside{grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr) auto}
.beside .frame img{width:auto;height:var(--full);object-fit:contain}
.beside .side{justify-content:flex-start;padding-inline:var(--air) 34px;padding-top:max(135px,var(--top))}
.beside .row{inset-inline:var(--air) 34px}
.beside .row>.mark:only-child{margin-inline-start:0}
.stand .frame{padding-bottom:var(--foot)}
.stand .frame img{object-fit:contain;object-position:100% 100%}
[dir=rtl] .stand .frame img{object-position:0 100%}
.stand .side{padding-bottom:60px}
.stand .side .row{display:none}

/* A comparison of words: one half above the other, or both side by side below the title. */
.two>.head{display:none}
.fields.columns{grid-template-columns:repeat(2,minmax(0,1fr))}
.columns>.head{grid-column:1/-1}
.columns>.head:empty{padding:0}
.columns>.half{justify-content:flex-start;padding-inline:var(--start) 40px;
  padding-block:calc(var(--air) - 14px) calc(var(--foot) + var(--air))}
.columns>.half.last{padding-inline:40px var(--end)}
.columns .row{inset-inline:40px var(--end)}
.half .large+.group{margin-top:calc(var(--air) - 18px)}

/* A comparison of pictures: upright ones side by side (.pair), others below each other. */
.fields.three{grid-template-rows:var(--seam) calc((100% - var(--foot) - var(--seam)) / 2) minmax(0,1fr)}
.fields.three.bare{grid-template-rows:calc((100% - var(--foot)) / 2) minmax(0,1fr)}
.fields.pair{grid-template-columns:repeat(2,minmax(0,1fr))}
.fields.pair>.up{grid-column:1/-1}
.fields.pair.bare{grid-template-rows:minmax(0,1fr)}
.half.upright,.half.wide>div{padding-top:calc(var(--air) - 14px)}
.bare>.half.upright,.bare>.half.wide:first-child>div{padding-top:var(--top)}
.half.upright{padding-inline:var(--start) 34px;padding-bottom:var(--foot)}
.half.upright.last{padding-inline:var(--air) 34px}
.half.upright img{margin-top:54px;flex:1 1 0;min-height:0;width:426px;object-fit:contain;object-position:0 100%}
[dir=rtl] .half.upright img{object-position:100% 100%}
.tall[dir=ltr] .half.upright.last{padding-inline-end:189px}
.tall .half.upright img{width:380px}
.tall[dir=rtl] .half.upright:not(.last) img{margin-inline-start:-109px}
.half.wide{padding-top:0;flex-direction:row;justify-content:space-between;padding-bottom:0;padding-inline-end:0}
.half.wide.last{padding-bottom:var(--foot)}
.half.wide img{align-self:flex-end;width:640px;max-height:calc(100% - 40px);object-fit:contain;object-position:100% 100%}
[dir=rtl] .half.wide img{object-position:0 100%}
`;

module.exports = { slide, css, family };
