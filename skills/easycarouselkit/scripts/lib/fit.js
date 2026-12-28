"use strict";

// Fits the words of one slide in its page. The seam, the sizes and the breaks of the lines
// are found together, as each decides the others, and what is found is drawn line by line.
//
//   lay        the function that runs in the page, with the sizes of lib/look.js and the units of
//              lib/figure.js: `(${lay})(${JSON.stringify(SCALE)}, ${JSON.stringify(UNITS)})`
//   tooMany    the words of the fault it gives where a slide's words do not fit
//
// lay() is handed over as text and sees no variable of this file: all it needs stands inside
// it. It expects the one <section> of lib/slides.js in the document, with its style sheet, its
// fonts loaded and its pictures decoded. It takes away the rows its plan does not draw and
// replaces the texts by their lines, so it runs once on a fresh section. It gives
//
//   { plan, seam,                     the arrangement and the height of the seam in pixels
//     parts: [{ part, size, lines }], each text as drawn; `size` is a list where a long word has
//                                     a size of its own; a hyphen drawn at a line's end is in
//                                     `lines`, while in the page it is the style sheet's
//     logo,                           whether the logo or the name stands on the slide
//     unseen,                         "all" where the logo went for its colors, which are not seen
//                                     there, "some" where it stands there and some hardly are, or ""
//     tooWide,                        whether the logo went as it would be too low there to be read
//     long, parted,                   the word that has a size of its own, or "", and what parts it
//     keeps,                          a long word that keeps the large words of a cover small, or ""
//     fault }                         null, or { over, from, fits, part, wide, parted }: so many words
//                                     are too many, from these on, so many fit, and of which text;
//                                     wide: the first of them is wider than its place
//
// `parted` is "hyphen" for a word a soft hyphen can part, "command" for a command, in which it
// would be five letters more, and "break" for all else, such as an address, which a hyphen
// would change, or a script that has none.
//
// How it chooses. Each way to set a slide has one score: the logarithm of the size, averaged
// over the letters, times the weight of the text, minus what its breaks, its seam, a missing
// logo and empty room cost. In a logarithm each step of the scale is worth the same, .12, so a
// cost is said in steps of size: a break that costs .12 may be avoided by going one step down.
// The numbers were found by drawing 38 carousels of eight brands and looking at each slide.

const { cut } = require("./params");

async function lay(SCALE, UNITS) {
  const section = document.querySelector("section");
  const fields = section.querySelector(".fields");
  const rightToLeft = section.dir === "rtl";
  const opening = section.matches(".cover,.end"); // the logo is large there and never left off

  // The languages that put no space between words, each with a letter that tells it.
  const UNSPACED = {
    ja: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, zh: /\p{Script=Han}/u, th: /\p{Script=Thai}/u,
    lo: /\p{Script=Lao}/u, km: /\p{Script=Khmer}/u, my: /\p{Script=Myanmar}/u,
  };
  const language = languageOf(section);
  const cjk = /^(ja|zh|ko)$/.test(language);
  const unspaced = Object.hasOwn(UNSPACED, language);
  const pen = document.createElement("canvas").getContext("2d");
  const PEN = 200; // the size the pen measures letters at
  const SMALLEST = 40; // the size words go down to where they do not fit

  const LOGO_AIR = 54; //   between the words and the logo or the sign below them
  const LOGO_SIDE = 50; //  between the logo and what stands beside it
  const WORDS_SIDE = 120; // between it and words, but on cover and end: nearer it looks like an emoji of theirs
  const FIELD_AIR = 40; //  from the lowest letter to the edge of its field
  const NAME_HIGH = 0.75; // the size of a name beside a sign, in shares of the sign's height
  const BLOCK_AIR = 24; //  from the ink of one text to that of the next, at the least
  const NO_LIMIT = 9999;

  // What a break costs, in the measure of the score.
  const COST = {
    sentence: -0.07, // the best place for one
    comma: -0.03,
    figure: 0.12, //    "12 / leaks"
    short: 0.11, //     after a word of up to three letters: "the / valve"
    torn: 0.1, //       between an adjective and its word: "a live / page"
    emoji: 0.3, //      an emoji begins a line, its word left behind: "Fresh bread / (bread)"
    unit: 0.45, //      a number loses its unit: "1,240 / ms"
    hyphen: 0.15,
    phrase: 0.15, //    the tail of one phrase, or the head of another, in a line
    alone: 0.12, //     one word in a line
    stair: 0.25, //     three lines or more of one word each
    verse: 2, //        a line more than were written, divided by the lines written
    shape: 1.6, //      times the square of what a line lacks of the widest
  };

  const STANZA = 0.5; // an empty line of a poem, in shares of the size
  const LONG = 20; //    letters a word has at the least to be long by itself
  const LARGE = 64; //   the size under which large words are small ones
  const PARTED = 14; //  letters from which on a soft hyphen in a word is worth a word
  const COVER = 91; //   the size under which the large words of a cover are small ones

  const sum = (values) => values.reduce((a, b) => a + b, 0);
  const clamp = (value, least, most) => Math.min(most, Math.max(least, value));
  const pixels = (element, property) => parseFloat(getComputedStyle(element)[property]) || 0;
  const shown = (element) => Boolean(element) && getComputedStyle(element).display !== "none";
  const told = (element, name) => JSON.parse(element.dataset[name]);

  // The language the lines are broken by: the slide's own, or, where at least half of its
  // letters are of a script without spaces, one of that script. None may be given, as with
  // Chinese signs alone, which do not say which Chinese they are, and a sentence without a
  // space would else be one word that fits nowhere.
  function languageOf({ lang, textContent }) {
    const own = lang.split("-")[0].toLowerCase();
    if (Object.hasOwn(UNSPACED, own)) return own;
    const letters = textContent.match(/\p{L}/gu) || [];
    const unspacedOnes = letters.filter((letter) => Object.values(UNSPACED).some((one) => one.test(letter)));
    const script = Object.keys(UNSPACED).find((name) => unspacedOnes.some((letter) => UNSPACED[name].test(letter)));
    return (unspacedOnes.length * 2 >= letters.length && script) || own || "en";
  }

  // ─── the logo and the sign ──────────────────────────────────────────────

  // Of each mark that is a picture: { ratio, low, full, wide(width) }. One with the name beside it
  // has these of the two together, and `alone`, those of its picture without the name.
  const logos = new Map();
  const named = []; //        those with the name beside them, with their pictures: [mark, picture]
  let anyGone = false; //     a logo whose colors are not seen on its field went
  let tooWide = false; //     a logo that would be too low to be read went

  // Each logo is measured by its ink and not by the frame of its file, as many files have an
  // empty edge. In one ink it may stand only where each of its separate parts has one color,
  // as a drawing of several would run together; else it keeps its colors, if they are only faint
  // there, or the name takes its place, or nothing. One so wide that it could not be read there
  // goes too, and no name comes: it stands on cover and end alone.
  async function readLogos() {
    for (let mark of section.querySelectorAll(".mark[data-mark]")) {
      const asked = told(mark, "mark");
      let picture = mark.matches(".named") ? mark.firstElementChild : mark;
      const { data, width, height } = await inkOf(asked.src);
      const ink = inkBox(data, width, height);
      if (!opening && lowestOf(asked, ratioOf(ink)) * ratioOf(ink) > asked.wide) {
        tooWide = true;
        mark.remove();
        continue;
      }
      if (picture.tagName !== "IMG" && asked.many && !partsOfOneColor(data, width, height)) {
        if (!asked.faint) {
          anyGone = true;
          if (asked.word) mark.replaceWith(nameMark(asked.word));
          else mark.remove();
          continue;
        }
        mark = picture = await inOwnColors(mark, asked.src);
      }
      const logo = logoOf(picture, asked, ink, width, height);
      if (picture === mark) logos.set(mark, logo);
      else {
        if (mark.querySelector(".word")) {
          logos.set(mark, withName(mark, logo));
          named.push([mark, picture]);
        }
        signAlone(mark, picture, logo);
      }
    }
  }

  // A sign and the name beside it, measured as one. The name is a size of the scale, at most NAME_HIGH
  // of the sign's height, so that its letters look as heavy as the sign: beside a sign that is too low
  // for the least size its field allows the sign grows. Where the two have to be smaller they go
  // down together from one size of the scale to the next.
  function withName(mark, sign) {
    const name = mark.lastElementChild;
    const least = told(name, "least");
    const high = Math.max(sign.full / sign.ratio, least / NAME_HIGH);
    const sizes = SCALE.filter((size) => size > least && size <= NAME_HIGH * high).reverse().concat(least);
    const [largest] = sizes;
    const gap = high / 3;
    const full = high * sign.ratio + gap + nameWide(name, largest);
    function wide(width) {
      const share = (sizes.find((size) => (full * size) / largest <= width) || least) / largest;
      sign.wide(high * sign.ratio * share);
      mark.style.gap = `${(gap * share).toFixed(1)}px`;
      name.style.fontSize = `${largest * share}px`;
    }
    wide(full);
    return { ratio: full / high, low: (high * least) / largest, full, wide, alone: sign };
  }
  // Measured beside the slide's own elements, as the corner it can stand in is not shown yet.
  function nameWide(name, size) {
    const copy = name.cloneNode(true);
    copy.style.cssText = `position:absolute;font-size:${size}px`;
    section.append(copy);
    const { width } = copy.getBoundingClientRect();
    copy.remove();
    return width;
  }

  // Puts the sign in the place of the two, and the two in the place of the sign.
  function signAlone(mark, picture, sign = logos.get(mark).alone) {
    picture.classList.replace("logo", "mark");
    picture.dataset.mark = mark.dataset.mark;
    mark.replaceWith(picture);
    logos.set(picture, sign);
    sign.wide(sign.full);
  }
  function signWithName(mark, picture) {
    picture.replaceWith(mark);
    mark.prepend(picture);
    picture.classList.replace("mark", "logo");
    delete picture.dataset.mark;
    const both = logos.get(mark);
    both.wide(both.full);
  }

  async function inOwnColors(mark, src) {
    const image = new Image();
    image.className = "mark faint";
    image.dataset.mark = mark.dataset.mark;
    image.src = src;
    await image.decode();
    mark.replaceWith(image);
    return image;
  }

  // Why the logo is not on the finished slide as its file has it, where that is for its colors.
  function unseenLogo() {
    const marks = [...section.querySelectorAll(".mark")].filter((mark) => mark.getClientRects().length > 0);
    if (marks.some((mark) => mark.matches(".faint"))) return "some";
    return anyGone && marks.every((mark) => mark.matches(".word")) ? "all" : "";
  }

  async function inkOf(src) {
    const image = new Image();
    image.src = src;
    await image.decode();
    const height = 480;
    const width = Math.round((height * image.naturalWidth) / image.naturalHeight);
    const context = new OffscreenCanvas(width, height).getContext("2d");
    context.drawImage(image, 0, 0, width, height);
    return { data: context.getImageData(0, 0, width, height).data, width, height };
  }

  function inkBox(data, width, height) {
    const box = { left: width, right: 0, top: height, bottom: 0 };
    for (let at = 0; at < width * height; at++) {
      if (data[at * 4 + 3] <= 24) continue;
      const x = at % width;
      const y = (at - x) / width;
      if (x < box.left) box.left = x;
      if (x > box.right) box.right = x;
      if (y < box.top) box.top = y;
      if (y > box.bottom) box.bottom = y;
    }
    return box;
  }

  function nameMark({ name, size }) {
    const mark = document.createElement("div");
    mark.className = "mark word";
    mark.style.fontSize = `${size}px`;
    mark.textContent = name;
    return mark;
  }

  // Whether every separate part of a picture has one color: each is filled from its first point
  // on, its soft edge left out of the comparison.
  function partsOfOneColor(data, width, height) {
    const seen = new Uint8Array(width * height);
    const solid = (at) => data[at * 4 + 3] > 127;
    for (let start = 0; start < width * height; start++) {
      if (seen[start] || !solid(start)) continue;
      const open = [start];
      let first = null;
      seen[start] = 1;
      while (open.length) {
        const at = open.pop();
        if (data[at * 4 + 3] > 250) {
          const color = [data[at * 4], data[at * 4 + 1], data[at * 4 + 2]];
          first ??= color;
          if (color.some((v, i) => Math.abs(v - first[i]) > 24)) return false;
        }
        const x = at % width;
        for (const next of [x ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
          if (next < 0 || next >= width * height || seen[next] || !solid(next)) continue;
          seen[next] = 1;
          open.push(next);
        }
      }
    }
    return true;
  }

  // How many times as wide as high a logo's ink is, and how low it may get. One over twice as wide
  // as high has letters in it, as a rule, and they are read from `lowWide` on.
  const ratioOf = (ink) => (ink.right - ink.left + 1) / (ink.bottom - ink.top + 1);
  const lowestOf = (asked, ratio) => (ratio > 2 ? asked.lowWide : asked.low);

  // A logo as large as its area of ink asks for, and how it is drawn at another width: an <img>
  // shows its ink alone by its view box, one in the field's ink is a mask moved to it.
  function logoOf(mark, asked, ink, width, height) {
    const inkHigh = ink.bottom - ink.top + 1;
    const ratio = ratioOf(ink);
    const low = lowestOf(asked, ratio);
    const full = Math.min(asked.wide, clamp(Math.sqrt(asked.area / ratio), low, asked.high) * ratio);
    function wide(markWide) {
      const markHigh = markWide / ratio;
      const scale = markHigh / inkHigh;
      mark.style.width = `${markWide.toFixed(1)}px`;
      mark.style.height = `${markHigh.toFixed(1)}px`;
      if (mark.tagName === "IMG") {
        const edges = [ink.top / height, (width - 1 - ink.right) / width, (height - 1 - ink.bottom) / height, ink.left / width];
        mark.style.objectViewBox = `inset(${edges.map((share) => `${share * 100}%`).join(" ")})`;
      } else {
        const [x, y] = [-ink.left * scale, -ink.top * scale];
        mark.style.mask = `url(${asked.src}) ${x}px ${y}px / ${width * scale}px ${height * scale}px no-repeat`;
      }
    }
    wide(full);
    return { ratio, low, full, wide };
  }

  // Puts the sign and the logo of each row side by side in the arrangement the slide has now.
  // False where a sign is wider than the slide; with `wrap`, the last way out, it breaks.
  function setRows(wrap) {
    for (const row of section.querySelectorAll(".row,.strip")) if (!setRow(row, wrap)) return false;
    return true;
  }

  function setRow(row, wrap) {
    const strip = row.matches(".strip");
    const sign = row.querySelector(":scope>.sign");
    const mark = row.querySelector(":scope>.mark");
    const logo = logos.get(mark);
    const wide = row.clientWidth - (strip ? pixels(row, "paddingLeft") + pixels(row, "paddingRight") : 0);
    if (mark) mark.style.display = "";
    if (logo && shown(row)) logoWithin(mark, logo, wide);
    else if (mark && shown(row)) nameWithin(mark, wide);
    if (mark && strip && row.querySelector(".group") && !row.matches(".under")) {
      if (opening) besideWords(mark, mostBeside(row));
      else if (wrap) mark.style.display = "none";
    }
    if (!sign || !shown(row)) return true;

    const field = row.parentElement;
    row.classList.remove("stack");
    if (!strip) field.style.paddingBottom = "";
    const markWide = !mark ? 0 : logo ? logo.full : mark.getBoundingClientRect().width;
    const signWide = (size) => {
      sign.style.fontSize = `${size}px`;
      return sign.getBoundingClientRect().width;
    };
    // The sign as large as it may be, then the logo: smaller where it must be, or left off, but
    // on cover and end above the sign.
    const sizes = told(sign, "sizes");
    const size = sizes.find((each) => signWide(each) + (mark ? LOGO_SIDE + markWide : 0) <= wide) || sizes.at(-1);
    let used = signWide(size);
    if (used > wide) {
      if (!wrap) return false;
      Object.assign(sign.style, { whiteSpace: "normal", overflowWrap: "anywhere", flex: "0 1 auto" });
      used = wide;
    }
    const left = wide - used - LOGO_SIDE;
    if (mark && used + LOGO_SIDE + markWide > wide) {
      if (logo && left / logo.ratio >= logo.low) logo.wide(left);
      else if (opening) row.classList.add("stack");
      else mark.style.display = "none";
    }
    if (!strip) field.style.paddingBottom = `${pixels(field, "paddingBottom") + row.getBoundingClientRect().height + LOGO_AIR}px`;
    return true;
  }

  // A logo wider than its row, as in the column beside an upright picture, gets smaller, and goes
  // where it could not be read then, and one with its name beside it on cover and end too.
  function logoWithin(mark, logo, wide) {
    logo.wide(Math.min(logo.full, wide));
    if ((!opening || logo.alone) && wide / logo.ratio < logo.low) mark.style.display = "none";
  }

  // A name longer than its row gets smaller on cover and end, and lines below 40 px. On the
  // other slides, where nobody misses it, it goes.
  function nameWithin(mark, wide) {
    if (opening) Object.assign(mark.style, { fontSize: "64px", whiteSpace: "", flex: "", maxWidth: "" });
    const own = mark.getBoundingClientRect().width;
    if (own <= wide) return;
    if (!opening) mark.style.display = "none";
    else if ((40 * own) / 64 <= wide) mark.style.fontSize = `${Math.floor((64 * wide) / own)}px`;
    else Object.assign(mark.style, { fontSize: "40px", whiteSpace: "normal", flex: "0 1 auto" });
  }

  // What the logo or the name may take of the strip of a cover, beside the words in it.
  const mostBeside = (strip) => 0.3 * (strip.clientWidth - 2 * pixels(strip, "paddingLeft"));

  // Beside words on a cover the large logo or name leaves them their place. A name that takes over
  // half of the row then breaks between its words.
  function besideWords(mark, wide) {
    const logo = logos.get(mark);
    if (logo) return logo.wide(Math.min(logo.full, wide));
    mark.style.fontSize = "64px";
    mark.style.whiteSpace = "";
    const size = (64 * wide) / mark.getBoundingClientRect().width;
    mark.style.fontSize = `${clamp(size, 40, 64)}px`;
    if (size < 40 * 0.6) Object.assign(mark.style, { whiteSpace: "normal", maxWidth: `${wide}px`, minWidth: "min-content" });
  }

  // ─── texts as units that stay together ──────────────────────────────────

  // A unit is what no line breaks: { from, to: [text node, offset], text, forced: a break was
  // written before it, blank: an empty line too, soft: its word goes on in the next one,
  // touches: no space before it, command: it holds one }.
  // A soft hyphen parts a word, and so does a hyphen in a long one, with three letters on each
  // side at the least. A command of up to 20 letters stays whole.
  function unitsOf(element) {
    const units = [];
    const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let goesOn = false; // the text before this node ended without a space
    let forced = false; // a <br> came since the last unit
    let blank = false; //  and another one
    for (let node; (node = walk.nextNode()); ) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName === "BR") [blank, forced, goesOn] = [forced, true, false];
        continue;
      }
      const command = Boolean(node.parentElement.closest("code"));
      const whole = command && node.data.length <= 20;
      let before = goesOn ? 0 : -1; // where the word before this one ended
      for (const [start, end] of wordsOf(node.data, whole)) {
        const text = node.data.slice(start, end);
        const touches = start === before && !forced;
        let at = start;
        for (const [index, piece] of piecesOf(text, whole).entries()) {
          const [from, to] = [[node, at], [node, (at += piece.length)]];
          const unit = { from, to, text: piece, forced: false, blank: false, touches: false, soft: false, command };
          const last = units.at(-1);
          if (index) {
            last.soft = true;
            units.push(unit);
          } else if (last && touches && !unspaced) {
            // A word that is heavier in part, or has its comma behind the heavier part.
            last.to = unit.to;
            last.text += piece;
            last.command ||= command;
          } else {
            units.push({ ...unit, forced, blank, touches });
            [forced, blank] = [false, false];
          }
        }
        before = end;
      }
      goesOn = node.data.length > 0 && !/[ \t\n]$/.test(node.data);
    }
    return unspaced ? joinedByPhrase(element, units) : units;
  }

  // Where each word of a text begins and ends. Japanese, Chinese and Thai have no space
  // between theirs, and a sign counts as a word there.
  function wordsOf(text, whole) {
    if (unspaced) {
      const parts = [...new Intl.Segmenter(language, { granularity: "word" }).segment(text)];
      return parts.filter((part) => part.segment.trim()).map((part) => [part.index, part.index + part.segment.length]);
    }
    return [...text.matchAll(whole ? /^[^]+$/g : /[^ \t\n]+/g)].map((match) => [match.index, match.index + match[0].length]);
  }
  function piecesOf(word, whole) {
    if (unspaced || whole) return [word];
    return word.split(word.length >= 14 ? /(?<=\u00ad)|(?<=\p{L}{3}-)(?=\p{L}{3})/u : /(?<=\u00ad)/);
  }

  // The units of a script without spaces joined to what Chrome keeps in one line: in Japanese
  // its phrases, elsewhere a word with the signs that may not begin or end a line. Chrome is
  // asked for each place once, by a line that ends right behind the unit before it, and behind
  // a wall so wide that a phrase that has no room goes down whole.
  function joinedByPhrase(element, units) {
    const wall = document.createElement("i");
    wall.style.cssText = "display:inline-block;width:3000px";
    element.prepend(wall);
    const left = element.getBoundingClientRect().left;
    const ends = units.map((unit) => boxOf(unit).right - left);
    const besideWall = (unit) => boxOf(unit).top < wall.getBoundingClientRect().bottom;
    element.style.whiteSpace = "normal";
    const mayBreak = units.map((unit, i) => {
      if (!i || !unit.touches) return true;
      element.style.width = `${ends[i - 1] + 2}px`;
      return besideWall(units[i - 1]) && !besideWall(unit);
    });
    element.style.whiteSpace = "";
    element.style.width = "";
    wall.remove();
    const joined = [];
    units.forEach((unit, i) => {
      if (mayBreak[i]) return joined.push(unit);
      joined.at(-1).to = unit.to;
      joined.at(-1).text += unit.text;
      joined.at(-1).command ||= unit.command;
    });
    return joined;
  }

  function boxOf({ from, to }) {
    const range = document.createRange();
    range.setStart(...from);
    range.setEnd(...to);
    return range.getBoundingClientRect();
  }

  // ─── a text and its measures ────────────────────────────────────────────

  const CLOSES = /[.!?…。！？:：]["”“»'’)\]」』]*$/u; // the end of a sentence
  const PAUSES = /[,;،؛、，\u2013]["”“»'’)\]」』]*$/u; //  a comma's place

  // After one of these the next word and the one after it belong together.
  const ARTICLES = {
    en: "a an the", de: "ein eine einen einem einer eines der die das den dem des", nl: "een de het",
    fr: "un une le la les des du", es: "un una el la los las", pt: "um uma o a os as", it: "un una uno il lo la i gli le",
  };
  const articles = Object.hasOwn(ARTICLES, language) ? ARTICLES[language].split(" ") : [];
  const bare = (text) => text.replace(/[^\p{L}\p{N}]/gu, "");

  // Emoji alone: pictures, flags and keycaps with what joins and tints them.
  const PICTURED = String.raw`[\p{Extended_Pictographic}\p{Regional_Indicator}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]`;
  const EMOJI = new RegExp(String.raw`^(?:${PICTURED}|[0-9#*]\ufe0f?\u20e3)+$`, "u");

  // A number as a word of its own, "1,240" and "(~3.5"; its next group, where it is written "10 000";
  // and the signs beside it: "%", "°C", "k€" and "€/kg" behind it, "€", "US$" and "%" before it.
  const NUMBER = /^[^\p{L}\p{M}]*\p{N}$/u;
  const GROUPS = [/(?<![\p{N}.,:])\p{Nd}{1,3}$/u, /^\p{Nd}{3}(?:[.,]\p{Nd}+)?$/u];
  const SIGN_BEHIND = /^(?:(?:k|\p{Lu}{0,2})\p{Sc}|[%‰٪°])(?!\p{N})/u;
  const SIGN_BEFORE = /^[^\p{L}\p{N}]*\p{Lu}{0,2}[\p{Sc}%٪]$/u;
  const isYear = ({ text }) => /^(?:19|20)\d\d$/.test(bare(text));

  // Units that are words of a language too, as in "a los 40 mi madre" and "ve 30 s dvěma dětmi", are
  // none in a slide of that language. In a language that is not here, and where none is known, none of
  // all these is one.
  const WORDS_TOO = {
    en: "t", de: "", fr: "", nl: "", pt: "", fi: "", tr: "ha mi", es: "ha mi", it: "ha mi Mio", ca: "cal ha mi", ro: "mi", pl: "mi",
    hu: "ha mi min s", sv: "ha min", da: "ha min", no: "ha mi min", nb: "ha mi min", nn: "ha mi min",
    cs: "k mi s", sk: "k mi s", hr: "k mi s", bs: "k mi s", sr: "k mi s", sl: "k mi oz s",
  };
  const spoken = section.lang.split("-")[0].toLowerCase(); // `language` is English where none is known
  const wordsToo = (Object.hasOwn(WORDS_TOO, spoken) ? WORDS_TOO[spoken] : Object.values(WORDS_TOO).join(" ")).split(" ");

  // Whether a word is the unit of the number before it: "ms", "ms," and, in Turkish, "ms'den". A capital
  // alone is one before a sign of money, "3,5 M €", as it begins something else more often, "10 T shirts".
  const UNIT_ENDS = language === "tr" ? /^(?:['\u2019]\p{L}+)?[^\p{L}\p{N}]*$/u : /^[^\p{L}\p{N}]*$/u;
  function isUnit({ text, soft }, beforeSign) {
    const name = UNITS.find((one) => text.startsWith(one) && UNIT_ENDS.test(text.slice(one.length)));
    return Boolean(name) && !soft && !wordsToo.includes(name) && (beforeSign || !/^\p{Lu}$/u.test(name));
  }

  // The words after which a break would part a number from its unit, "1,240 / ms", "€ / 12" and
  // "3 Mio. / €", as their places in the text; and the groups of such a number, "10 / 000 km".
  function measuresIn(units) {
    const held = new Set();
    const is = (pattern, i) => Boolean(units[i]) && pattern.test(units[i].text);
    const joined = (i) => Boolean(units[i]) && !units[i].forced;
    // A sign with a number on either side could be the one's or the other's, so it is left alone, but
    // for one after a year, "in 2024 € 5 million".
    const signBehind = (i) => joined(i) && is(SIGN_BEHIND, i) && !(is(SIGN_BEFORE, i) && is(NUMBER, i + 1));
    for (let at = 0; at < units.length; at++) {
      if (!is(NUMBER, at)) continue;
      let end = at;
      while (joined(end + 1) && is(GROUPS[0], end) && is(GROUPS[1], end + 1)) end++;
      const first = at && joined(at) && is(SIGN_BEFORE, at - 1) && (!is(NUMBER, at - 2) || isYear(units[at - 2])) ? at - 1 : at;
      let last = end;
      if (joined(last + 1) && isUnit(units[last + 1], signBehind(last + 2))) last++;
      if (signBehind(last + 1)) last++;
      if (first < at || last > end) for (let i = first; i < last; i++) held.add(i);
      at = last;
    }
    return held;
  }

  // What a break after the unit at `i` costs, `held` being what measuresIn() found.
  function breakCost(units, i, held) {
    const { text, soft } = units[i];
    if (units[i + 1] && EMOJI.test(units[i + 1].text) && !EMOJI.test(text)) return COST.emoji;
    if (held.has(i)) return COST.unit;
    if (soft) return COST.hyphen;
    if (CLOSES.test(text)) return COST.sentence;
    if (PAUSES.test(text)) return COST.comma;
    if (cjk) return 0;
    const word = bare(text);
    if (/^\d+$/.test(word)) return COST.figure;
    const capitals = word.length > 1 && word === word.toUpperCase() && word !== word.toLowerCase(); // "API"
    if (word.length <= 3 && !capitals) return COST.short;
    const next = units[i + 1];
    const tears = next && i && bare(next.text).length > 4 && articles.includes(bare(units[i - 1].text).toLowerCase());
    return tears ? COST.torn : 0;
  }

  function fontOf(element) {
    const style = getComputedStyle(element);
    const stretch = parseFloat(style.fontStretch);
    const width = stretch < 80 ? "condensed " : stretch < 95 ? "semi-condensed " : ""; // all a canvas knows of it
    return `${width}${style.fontWeight} ${PEN}px ${style.fontFamily}`;
  }

  // A text as the search needs it: its units with their places at 100 px and the reach of their
  // letters above and below the line, in shares of the size; the height of its capitals; its font.
  function readText(element, large) {
    const font = fontOf(element);
    pen.font = font;
    element.style.letterSpacing = `${(large ? closer(element.textContent) : 0).toFixed(3)}em`;
    element.style.fontSize = "100px";
    const units = unitsOf(element);
    const hyphen = pen.measureText("-").width / 2; // at 100 px, as the boxes are
    const held = measuresIn(units);
    units.forEach((unit, i) => {
      const reach = pen.measureText(unit.text);
      const closes = CLOSES.test(unit.text);
      Object.assign(unit, {
        up: reach.actualBoundingBoxAscent / PEN, down: reach.actualBoundingBoxDescent / PEN,
        hyphen: unit.soft && unit.text.endsWith("\u00ad") ? hyphen : 0,
        breakCost: breakCost(units, i, held), short: bare(unit.text).length <= 3, closes, pauses: closes || PAUSES.test(unit.text),
      });
    });
    measure(units);
    return { element, units, capital: capitalOf(element), large, font };
  }

  // How wide each unit is and the space before it, at 100 px. Words that run against their line,
  // as two Latin ones in an Arabic text, stand there in the other order, so that neither the end
  // of one from the beginning of another nor the box around both is the width of a line that
  // holds only some of them. Where the units do not follow each other the spaces are the rest of
  // their line, shared among them.
  function measure(units) {
    const lines = [];
    units.forEach((unit, i) => {
      if (!i || unit.forced) lines.push([]);
      const pieces = piecesDrawn(unit);
      Object.assign(unit, { wide: sum(pieces.map(([left, right]) => right - left)), gap: 0, left: pieces[0][0], right: pieces.at(-1)[1] });
      lines.at(-1).push(unit);
    });
    for (const line of lines) {
      const gapAt = (i) => (rightToLeft ? line[i - 1].left - line[i].right : line[i].left - line[i - 1].right);
      const joints = line.map((_, i) => i).slice(1);
      if (line.every(({ wide, left, right }) => Math.abs(right - left - wide) < 1) && joints.every((i) => gapAt(i) > -1)) {
        for (const i of joints) line[i].gap = gapAt(i);
        continue;
      }
      const spaced = joints.filter((i) => !line[i].touches && !line[i - 1].soft);
      const whole = Math.max(...line.map((unit) => unit.right)) - Math.min(...line.map((unit) => unit.left));
      for (const i of spaced) line[i].gap = Math.max(0, whole - sum(line.map((unit) => unit.wide))) / spaced.length;
    }
  }
  // Where a unit is drawn, from left to right, as [left, right]: in two pieces where its comma
  // stands at the other end of the words that run against the line.
  function piecesDrawn({ from, to }) {
    const range = document.createRange();
    range.setStart(...from);
    range.setEnd(...to);
    const pieces = [];
    for (const { left, right } of [...range.getClientRects()].sort((a, b) => a.left - b.left)) {
      if (pieces.length && left <= pieces.at(-1)[1] + 0.5) pieces.at(-1)[1] = Math.max(pieces.at(-1)[1], right);
      else pieces.push([left, right]);
    }
    return pieces.length ? pieces : [[0, 0]];
  }

  // Fonts are spaced for small sizes. Large words are drawn together until two n stand .1 em
  // apart, by .03 em at the most, but not in one-width letters, and only in scripts whose
  // letters stand alone.
  function closer(text) {
    const n = pen.measureText("n");
    const oneWidth = pen.measureText("i").width === pen.measureText("m").width;
    if (oneWidth || !/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\P{L}]*$/u.test(text)) return 0;
    return clamp(0.1 - (n.width - n.actualBoundingBoxLeft - n.actualBoundingBoxRight) / PEN, -0.03, 0);
  }

  function capitalOf(element) {
    const copy = element.cloneNode(false);
    copy.textContent = "H";
    element.after(copy);
    const height = copy.getBoundingClientRect().height / 100;
    copy.remove();
    return height;
  }

  // How wide a unit is in a line of this size, at 100 px. A command, .92 of its line's size, is
  // never drawn smaller than the smallest words, so in small lines it takes more of their width.
  const wideAt = ({ wide, command }, size) => (command ? wide * Math.max(1, SMALLEST / (0.92 * size)) : wide);

  // ─── the breaks of one text at one size ─────────────────────────────────

  // For each number of lines the best way to break a text at `size` in `width`:
  // { count, lines: [[first, last] unit], cost, own, wide: of each line, sizes: of each line }.
  // `own` is { at, size }: a unit too long to be large, which has a line and a size of its own.
  // `few`: only the least number of lines is asked for.
  function waysToBreak({ units }, size, width, most, few, own = null) {
    const count = units.length;
    const room = ((width - 1) * 100) / size; // at 100 px, as the units are measured
    const ends = []; // of each unit, had they all one line
    const wides = units.map((unit) => wideAt(unit, size));
    units.forEach((unit, i) => ends.push((i ? ends[i - 1] + unit.gap : 0) + wides[i]));
    // The unit with a size of its own is a line by itself, told as wide as it is there.
    const ownWide = own && (wideAt(units[own.at], own.size) * own.size) / size;
    const lineWide = (i, j) => (own && i === own.at ? ownWide : ends[j] - ends[i] + wides[i] + units[j].hyphen);
    const begins = (i) => units[i].forced || (own && (i === own.at || i === own.at + 1)); // a line begins here whatever it costs
    const linesIn = (limit) => {
      let lines = 1;
      let first = 0;
      for (let i = 1; i < count; i++) {
        if (!begins(i) && lineWide(first, i) <= limit) continue;
        lines++;
        first = i;
      }
      return lines;
    };
    const widest = Math.max(...units.map((unit, i) => lineWide(i, i)));
    if (widest > room) return [];
    const least = linesIn(room);

    // What one of `lines` lines costs beside a widest one of `limit`. The last line may be short,
    // so its shape counts half.
    function lineCost(i, j, limit, lines) {
      const lacks = 1 - lineWide(i, j) / limit;
      const last = j === count - 1;
      const alone = i === j && lines > 1 && !(own && i === own.at);
      const shape = (COST.shape * lacks * lacks * (last ? 0.5 : 1)) / lines;
      const tail = i < j && units[i].pauses ? COST.phrase : 0;
      if (last) return shape + (alone && lacks > 0.5 ? COST.alone + (units[j].short ? COST.short : 0) : 0) + tail;
      const head = i < j && units[j - 1].pauses && !units[j].pauses ? COST.phrase : 0;
      const single = !alone || units[j].closes ? 0 : unspaced ? COST.alone / 2 : COST.alone + (lacks > 0.12 ? 0.04 : 0);
      return shape + single + (tail + head) + units[j].breakCost;
    }

    // The breaks into `lines` lines of at most `limit` that cost least, each line's cost by itself,
    // so the best way to a unit is the best one to the line before it and that line. Or null.
    function cheapest(lines, limit) {
      const cost = Array.from({ length: lines + 1 }, () => Array(count + 1).fill(Infinity));
      const from = Array.from({ length: lines + 1 }, () => Array(count + 1).fill(-1));
      cost[0][0] = 0;
      for (let line = 1; line <= lines; line++) {
        for (let end = line; end <= count; end++) {
          for (let start = end - 1; start >= line - 1; start--) {
            if (lineWide(start, end - 1) > limit) {
              if (units[end - 1].hyphen) continue; // without its hyphen a longer line may fit again
              break;
            }
            const sofar = cost[line - 1][start] + lineCost(start, end - 1, limit, lines);
            if (sofar < cost[line][end]) [cost[line][end], from[line][end]] = [sofar, start];
            if (begins(start)) break;
          }
        }
      }
      if (cost[lines][count] === Infinity) return null;
      const found = [];
      for (let line = lines, end = count; line > 0; line--) {
        found.unshift([from[line][end], end - 1]);
        end = from[line][end];
      }
      return found;
    }

    // What the whole text costs so, now that its widest line is known.
    function textCost(lines) {
      const limit = Math.max(...lines.map(([i, j]) => lineWide(i, j)));
      const written = units.filter((unit) => unit.forced).length + 1;
      return sum(lines.map(([i, j]) => lineCost(i, j, limit, lines.length))) +
        (lines.length > 2 && lines.every(([i, j]) => i === j) ? COST.stair : 0) +
        (written > 2 ? (COST.verse * (lines.length - written)) / written : 0); // a poem keeps its lines
    }

    // The narrowest limit this number of lines takes, by halves.
    function narrowest(lines) {
      if (linesIn(widest) <= lines) return widest;
      let [low, high] = [widest, room];
      for (let step = 0; step < 14; step++) {
        const middle = (low + high) / 2;
        if (linesIn(middle) <= lines) high = middle;
        else low = middle;
      }
      return high;
    }

    const ways = [];
    for (let lines = least; lines <= Math.min(most, count, few ? least : least + 6); lines++) {
      const limit = narrowest(lines);
      let best = null;
      // Even lines are the narrowest ones; a little more room may let a line end where a phrase does.
      for (const more of [1, 1.04, 1.09, 1.15, 1.25, 1.4]) {
        const found = cheapest(lines, Math.min(room, limit * more + 0.01));
        if (!found) continue;
        const cost = textCost(found);
        if (best && cost >= best.cost) continue;
        const wide = found.map(([i, j]) => (lineWide(i, j) * size) / 100);
        best = { count: lines, lines: found, cost, own, wide, sizes: found.map(([i]) => (own && i === own.at ? own.size : size)) };
      }
      if (best) ways.push(best);
    }
    return ways;
  }

  // How far the letters of a line reach above ("up") or below ("down") it, in shares of the size.
  const reachOf = (text, [first, last], side) => Math.max(...text.units.slice(first, last + 1).map((unit) => unit[side]));

  // The distance of the lines, in shares of the size, one for all lines of a text, so that they
  // stand evenly. Large ones stand as close as their own letters let them, with more air at
  // small sizes; small ones have room to be read. Beside a long word that has a size of its
  // own the share is that of the larger one of two lines.
  function leadingOf(text, { lines, sizes }, size) {
    if (!text.large) {
      const letters = Math.max(...text.units.map((unit) => unit.up)) + Math.max(...text.units.map((unit) => unit.down));
      return Math.max(cjk ? 1.5 : 1.27, letters + 0.1);
    }
    const air = 0.07 + clamp((130 - size) / 80, 0, 1) * 0.08;
    const met = lines.slice(1).map((line, i) => {
      const larger = Math.max(sizes[i], sizes[i + 1]);
      return reachOf(text, lines[i], "down") * (sizes[i] / larger) + reachOf(text, line, "up") * (sizes[i + 1] / larger) + air;
    });
    return Math.max(cjk ? 1.25 : 1, ...met);
  }
  // From the foot of each line to that of the next, in pixels: that share of the larger one of
  // the two, less what the capitals of a smaller one below lack, so that the white between two
  // lines is the same above a small line and below it.
  function stepsOf(text, { lines, sizes }, size, leading) {
    return lines.slice(1).map(([first], i) => {
      const lacks = text.capital * Math.max(0, sizes[i] - sizes[i + 1]);
      return leading * Math.max(sizes[i], sizes[i + 1]) - lacks + (text.units[first].blank ? STANZA * size : 0);
    });
  }

  // ─── a block: the texts of a slide that share one size ──────────────────

  const blocks = new Map(); // from its element
  const known = new Map(); //  the settings of a block at a width, by both
  let tooLong = false; //      a block has more words than any slide holds, and the last of them went

  function readBlock(element) {
    const asked = told(element, "fit");
    // On a slide that is one field now, as its strip went, large words may be as large as there.
    if (stripGone && asked.whole) asked.max = asked.whole;
    const large = element.matches(".large");
    const loud = large || element.matches(".loud"); // in the title's font
    const texts = large ? [element] : [...element.querySelectorAll("[data-part]")];
    const rest = shorten(texts);
    if (rest) tooLong = true;
    return {
      rest, room: 0,
      indent: 0, ...asked, element, id: blocks.size, large, items: element.matches(".items"),
      // The signs of Chinese, Japanese and Korean fill their whole square and look larger.
      max: cjk && loud && asked.role !== "figure" ? asked.max * 0.8 : asked.max,
      above: pixels(element, "marginTop"),
      texts: texts.map((each) => readText(each, loud)).filter((text) => !rest || text.units.length),
    };
  }

  // Takes from the texts of a block all that comes after twice as many words as would cover the
  // whole slide in the smallest size, line at line, and gives how many it took. The search below
  // asks every word for its place, and 20,000 of them, which no slide holds, kept it busy for
  // more than a minute.
  function shorten(texts) {
    const { width, height } = section.getBoundingClientRect();
    let room = (2 * width * height) / SMALLEST ** 2; // in shares of the size, as the pen measures
    let taken = "";
    for (const element of texts) {
      pen.font = fontOf(element);
      const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node; (node = walk.nextNode()); ) {
        const wide = pen.measureText(node.data).width / PEN;
        if (wide > room) {
          const about = Math.floor(node.data.length * Math.max(0, room / wide));
          const space = unspaced ? 0 : node.data.slice(about).search(/\s/);
          const at = space < 0 ? node.data.length : about + space;
          taken += ` ${node.data.slice(at)}`;
          node.data = node.data.slice(0, at);
        }
        room -= wide;
      }
    }
    return countWords(taken);
  }

  const segmenter = new Intl.Segmenter(language, { granularity: "word" });
  const countWords = (text) => (text ? [...segmenter.segment(text)].filter(({ isWordLike }) => isWordLike).length : 0);

  // Every way to set a block in a width: a Map from the size to a list of
  // { block, size, texts: ways of its texts with { leading, steps, height }, height, score }.
  function settingsOf(block, width) {
    const key = `${block.id} ${width} ${block.min} ${block.max}`;
    if (known.has(key)) return known.get(key);
    const settings = new Map();
    const alone = block.texts.length === 1 && block.large;
    block.room = Math.max(block.room, width - block.indent * block.min);
    const keep = (size, ways) => {
      if (!settings.has(size)) settings.set(size, []);
      settings.get(size).push(settingOf(block, size, ways));
    };
    const long = alone ? longWord(block, width) : null;
    for (const size of SCALE.filter((each) => each <= block.max && each >= block.min)) {
      const ways = block.texts.map((text) => waysToBreak(text, size, width - block.indent * size, block.lines, !block.large));
      if (long && size >= long.size * 1.4 && size <= long.size * 2.1) {
        for (const way of waysToBreak(block.texts[0], size, width, block.lines, false, long)) keep(size, [way]);
      }
      if (ways.some((each) => !each.length)) continue;
      if (alone) for (const way of ways[0]) keep(size, [way]);
      else keep(size, ways.map((each) => each[0]));
    }
    known.set(key, settings);
    return settings;
  }

  // A word more than 1.6 times as wide as the next one keeps them all small, so it may have a size
  // of its own, the largest that holds it: where it is long by itself, or, in a narrow place, keeps
  // more letters than it has itself under LARGE. "The administration" has one size: the word that
  // matters would else be half as large as the small one before it. Not where a soft hyphen can
  // part it, and not in the heads of a comparison (`even`), which have one size.
  function longWord(block, width) {
    const { units } = block.texts[0];
    const wide = units.map((unit) => unit.wide);
    const [first, second] = [...wide].sort((a, b) => b - a);
    if (!second || first <= 1.6 * second || block.even || units.some((unit) => unit.soft)) return null;
    const at = wide.indexOf(first);
    const least = block.min < 64 ? 40 : 64;
    const fits = (size) => (wideAt(units[at], size) * size) / 100 <= width - 1;
    const size = SCALE.filter((each) => each >= least && each <= block.max && fits(each)).at(-1);
    const letters = units.map((unit) => [...bare(unit.text)].length);
    const long = letters[at] >= LONG || (size < LARGE && sum(letters) > 2 * letters[at]);
    return size && long ? { at, size } : null;
  }

  // What parts a unit that is too long, as `parted` at the head of this file says it.
  function partedBy({ text, command }) {
    if (command) return "command";
    return !unspaced && /^[^\p{L}[]*[\p{L}\p{M}\u2019'-]+[^\p{L}\p{N}]*$/u.test(text) ? "hyphen" : "break";
  }

  // The word that keeps the large words of a cover small though it has no size of its own: were it
  // broken in the middle, they would be larger than small ones. One that has its soft hyphen is
  // passed over, and what no hyphen can part.
  function keeperOf(best) {
    const large = (found) => found?.parts.flatMap(({ places }) => places.flatMap(({ picked }) => picked)).find(({ block }) => block.large);
    const found = large(best);
    if (!section.matches(".cover") || !found || found.size >= COVER || found.texts[0].own) return "";
    const [text] = found.block.texts;
    const { units } = text;
    const long = units.filter((unit, i) =>
      [...bare(unit.text)].length >= PARTED && partedBy(unit) === "hyphen" && !units[i - 1]?.text.endsWith("\u00ad"));
    if (!long.length) return "";
    const longest = long.reduce((one, other) => (other.wide > one.wide ? other : one));
    text.units = units.flatMap((unit) => (unit === longest ? halvesOf(text, unit) : [unit]));
    known.clear();
    const other = large(solve(section.matches(".tight")));
    text.units = units;
    known.clear();
    return other && other.size >= COVER ? longest.text : "";
  }
  // A unit in two for the search alone, as a soft hyphen in its middle would part it.
  function halvesOf(text, unit) {
    pen.font = text.font;
    const hyphen = pen.measureText("-").width / 2;
    const first = { ...unit, wide: unit.wide / 2, hyphen, soft: true, breakCost: COST.hyphen, closes: false, pauses: false };
    return [first, { ...unit, wide: unit.wide / 2, gap: 0, forced: false, blank: false, touches: true }];
  }

  function settingOf(block, size, ways) {
    const texts = ways.map((way, i) => {
      const text = block.texts[i];
      const leading = leadingOf(text, way, size);
      const steps = stepsOf(text, way, size, leading);
      const letters = way.lines.map(([first, last]) => sum(text.units.slice(first, last + 1).map((unit) => unit.text.length)));
      const logarithm = sum(letters.map((n, line) => n * Math.log(way.sizes[line]))) / sum(letters);
      return { ...way, leading, steps, height: text.capital * way.sizes[0] + sum(steps), logarithm };
    });
    const count = texts.length;
    const height = sum(texts.map((text) => text.height)) + (count - 1) * block.gap[0] * size;
    const score = block.weight * ((block.pull * sum(texts.map((text) => text.logarithm))) / count - costOf(block, size, texts));
    return { block, size, texts, height, score };
  }

  // Breaks weigh half in small words. Below 57 px, which is what a phone shows well, each step
  // down costs more. Items that wrap are hard to tell apart, the more so the more of them do.
  function costOf(block, size, texts) {
    const breaks = sum(texts.map((text) => text.cost)) / texts.length;
    if (block.large) return breaks;
    const wrapped = texts.filter((text) => text.count > 1).length;
    const wraps = !wrapped ? 0 : block.items ? 0.12 + 0.25 * (wrapped / texts.length) ** 2 : wrapped * 0.012;
    return breaks * 0.5 + 0.75 * Math.max(0, Math.log(57 / size)) + wraps;
  }

  // ─── a field and what stands in it ──────────────────────────────────────

  // The room a field has at the height the seam has now.
  function roomOf(field) {
    const box = field.getBoundingClientRect();
    const [top, foot, left, right] = ["paddingTop", "paddingBottom", "paddingLeft", "paddingRight"].map((side) => pixels(field, side));
    const strip = field.matches(".strip");
    const row = field.querySelector(":scope>.row");
    const mark = field.querySelector(":scope>.mark,:scope>.row>.mark");
    const markSeen = shown(mark) && (strip || shown(row));
    const markBox = markSeen ? mark.getBoundingClientRect() : null;
    const picture = field.matches(".upright") ? field.querySelector("img") : null;
    const signed = shown(row) && row.querySelector(".sign");
    const under = markSeen && field.matches(".under"); // the logo has a row of its own there
    const air = strip && markSeen && !under ? pixels(field, "columnGap") : 0; // between the words of a strip and its logo
    const beside = air ? markBox.width + air : 0;
    return {
      field, strip, air, below: Boolean(signed || under), blocks: blocksOf(field),
      stands: field.matches(".up") && !field.closest(".columns,.beside"), // its words stand on the seam
      height: box.height, top, foot, covered: coveredOf(field, box),
      // 685: a wide picture of a comparison, 640 px, and its distance from the words.
      width: box.width - left - right - beside - (field.matches(".wide") ? 685 : 0),
      // 420: what an upright picture of a comparison keeps, 366 px of its own and 54 above it.
      free: box.height - top - foot - (picture ? 420 : 0) - (under ? markBox.height + LOGO_AIR : 0),
      // How high that picture would be in its full width.
      pictureHigh: picture ? (pixels(picture, "width") * picture.naturalHeight) / picture.naturalWidth || NO_LIMIT : 0,
      // A logo the words may run into, as it stands in the field's corner by itself. Below a sign
      // the field's foot keeps them away. In a narrow column all that is as low as it meets it.
      mark: markSeen && !strip && !signed
        ? { top: markBox.top - box.top, bottom: markBox.bottom - box.top, width: markBox.width, column: Boolean(field.closest(".beside")) }
        : null,
    };
  }
  // How much of a field lies under what a place covers: at the foot of a slide of 9:16, but not
  // where a strip stands below the fields.
  function coveredOf(field, box) {
    if (box.bottom < section.getBoundingClientRect().bottom - 1) return 0;
    return parseFloat(getComputedStyle(field).getPropertyValue("--foot")) || 0;
  }
  const blocksOf = (field) =>
    [...field.querySelectorAll("[data-fit]")].map((each) => blocks.get(each)).filter((block) => block.texts.length);

  // Whether a figure grows out of the field below it: only a large one, and only one whose signs
  // all stand on the line, as a tail would be cut off.
  const grows = ({ block, size }) => block.grows && size >= 296 && Math.max(...block.texts[0].units.map((unit) => unit.down)) < 0.035;

  // From one block to the next: what the style sheet gives, more where letters that hang from the
  // last line would come too near to those that rise from the next.
  function between(upper, lower) {
    const [text, way] = [upper.block.texts.at(-1), upper.texts.at(-1)];
    const [next, nextWay] = [lower.block.texts[0], lower.texts[0]];
    const hangs = reachOf(text, way.lines.at(-1), "down") * way.sizes.at(-1);
    const rises = Math.max(0, reachOf(next, nextWay.lines[0], "up") - next.capital) * nextWay.sizes[0];
    return Math.max(lower.block.above, hangs + rises + BLOCK_AIR);
  }

  // One setting of each block put into a field: { room, picked, gaps: from text to text in each
  // block, in its size, hit: the logo is in the way, deep: how far the last block is lifted (or
  // sunk, below 0), idle: what the empty room costs, score }. Null where they are too high. `side`
  // is how far the logo has to be from words beside it.
  function place(room, picked, side = LOGO_SIDE) {
    const deep = depthOf(room, picked.at(-1));
    const free = room.free - sum(picked.map((one, i) => one.height + (i ? between(picked[i - 1], one) : 0))) - deep;
    if (free < 0) return null;
    let left = free;
    const gaps = picked.map(({ block, texts, size }) => {
      const count = texts.length - 1;
      if (!count) return 0;
      const gap = Math.min(block.gap[1], block.gap[0] + left / count / size);
      left -= (gap - block.gap[0]) * count * size;
      return gap;
    });
    const hit = (room.mark || room.air) && !room.stands ? !clearOfMark({ room, picked, deep }, gaps, side) : false;
    const empty = left / room.height;
    const score = sum(picked.map((one) => one.score)) -
      (hit ? (opening ? 9 : 0.16) : 0) + // never left off on cover and end
      (room.pictureHigh ? 1.5 * Math.log(Math.min(free + 366, room.pictureHigh) / 1000) : 0); // the height that is left for the picture
    return { room, picked, gaps, hit, deep, idle: idleCost(room, empty), score };
  }

  // How far the last line has to be from the foot of its field beyond the style sheet's distance,
  // so that its lowest letter keeps its air, above what is covered too, or from the ink of the row
  // below it. A figure that grows goes down to the seam.
  function depthOf(room, last) {
    if (room.stands && grows(last)) return -room.foot;
    if ((room.strip && !room.below) || room.pictureHigh) return 0;
    const way = last.texts.at(-1);
    const below = reachOf(last.block.texts.at(-1), way.lines.at(-1), "down") * way.sizes.at(-1);
    if (room.below) return Math.max(0, below + BLOCK_AIR - LOGO_AIR);
    return Math.max(0, below + FIELD_AIR - (room.foot - room.covered));
  }

  // What stays empty looks meant above large words, up to a third of the field, and like
  // something missing below small ones, under a picture twice as much.
  function idleCost(room, empty) {
    if (room.strip || room.pictureHigh) return 0;
    if (room.stands) return 0.4 * Math.max(0, empty - 0.35) ** 2;
    return (fields.matches(".over") ? 2 : 1) * Math.max(0, empty - 0.1) ** 2;
  }

  // Whether the words keep clear of the logo at the field's foot. The distances between them give
  // way step by step before the logo does, and `gaps` holds then what was found.
  function clearOfMark(placed, gaps, side) {
    for (const share of [1, 0.75, 0.5, 0.25, 0]) {
      const tried = placed.picked.map(({ block }, i) => (gaps[i] ? block.gap[0] + share * (gaps[i] - block.gap[0]) : 0));
      if (meetsMark(placed, tried, side)) continue;
      gaps.splice(0, gaps.length, ...tried);
      return true;
    }
    return false;
  }
  function meetsMark(placed, gaps, side) {
    const { room, picked } = placed;
    // In a strip all lines stand beside the logo.
    const widest = ({ block, size, texts }) => Math.max(...texts.flatMap((way) => way.wide)) + block.indent * size;
    if (room.air) return picked.some((one) => widest(one) > besideLogo(room, side));
    const tops = topsOf(placed, gaps);
    return picked.some((one, i) => {
      let y = tops[i];
      return one.texts.some((way, k) => {
        const upper = y;
        y += way.height + gaps[i] * one.size;
        return way.lines.some((_, line) => lineMeets(room, one, k, line, upper + sum(way.steps.slice(0, line)), side));
      });
    });
  }
  // Whether a line whose capitals begin at `upper` is level with the logo and comes too near to it.
  // The words keep LOGO_AIR above it from the line they stand on, and right over it their ink keeps
  // BLOCK_AIR as well, as the tail of an Arabic letter reaches far below the line.
  function lineMeets(room, { block, size, texts }, k, line, upper, side) {
    const { mark } = room;
    const way = texts[k];
    const lower = upper + block.texts[k].capital * way.sizes[line];
    const reaches = (far) => mark.column || way.wide[line] + block.indent * size > besideLogo(room, far);
    if (upper >= mark.bottom + 20) return false;
    if (lower > mark.top - LOGO_AIR && reaches(side)) return true;
    const hangs = reachOf(block.texts[k], way.lines[line], "down") * way.sizes[line];
    return lower + hangs > mark.top - BLOCK_AIR && reaches(BLOCK_AIR);
  }
  // Where each block begins, from the top of its field. A line after the items of a list stands at
  // the foot of the field, as .items:has(+.group) has it, however close together the items are.
  function topsOf({ room, picked, deep }, gaps) {
    const highOf = ({ texts, size }, gap) => sum(texts.map(({ height }) => height)) + (texts.length - 1) * gap * size;
    let y = room.top;
    return picked.map((one, i) => {
      const high = highOf(one, gaps[i]);
      const afterItems = i > 0 && picked[i - 1].block.items;
      if (afterItems) y = room.height - room.foot - deep - high;
      else if (i) y += between(picked[i - 1], one);
      y += high;
      return y - high;
    });
  }
  // The width a field leaves for words that stand so far from the logo beside them.
  const besideLogo = ({ air, mark, width }, side) => (air ? width + air : width - mark.width) - side;

  // The best way to fill some fields together: { places, score }, or null. What has the same role
  // in them has one size and one distance. `least` is the size of the slide's large line, from
  // which the size of small words is bound. Every size of every role is tried, those that cannot
  // reach the best score so far without being placed.
  function fitFields(group, title = NO_LIMIT) {
    const rooms = group.map(roomOf);
    const settings = rooms.map((room) => room.blocks.map((block) => settingsOf(block, room.width)));
    const roles = [...new Set(rooms.flatMap((room) => room.blocks.map((block) => block.role)))];
    const over = Number(fields.dataset.over);
    const pictured = rooms.some((room) => room.pictureHigh);

    // Of each role its blocks with their settings, the sizes all of them have, and the best score
    // each size can bring.
    const everyBlock = rooms.flatMap((room, i) => room.blocks.map((block, k) => ({ block, settings: settings[i][k] })));
    const byRole = roles.map((role) => {
      const all = everyBlock.filter(({ block }) => block.role === role);
      const { block } = all[0];
      const common = SCALE.filter((size) => all.every((one) => one.settings.has(size)));
      const bestOf = (one, size) => Math.max(...one.settings.get(size).map((setting) => setting.score));
      const promise = new Map(common.map((size) => [size, sum(all.map((one) => bestOf(one, size))) / rooms.length]));
      return { role, under: block.under, sizes: common.filter((size) => size <= title / (block.large ? 1.1 : over)), promise };
    });
    const inBounds = (sizes) =>
      byRole.every(({ role, under }) => !under || !sizes.has(under[0]) || sizes.get(role) <= sizes.get(under[0]) * under[1]);

    // The best places in one room for a size of each role, over all breaks these sizes have.
    function bestPlace(at, sizes) {
      const room = rooms[at];
      let best = null;
      const walk = (k, picked) => {
        if (k < room.blocks.length) {
          for (const setting of settings[at][k].get(sizes.get(room.blocks[k].role))) walk(k + 1, [...picked, setting]);
          return;
        }
        const placed = place(room, picked);
        if (placed && (!best || placed.score - placed.idle > best.score - best.idle)) best = placed;
      };
      walk(0, []);
      return best;
    }

    let found = null;
    const walk = (k, sizes, promise) => {
      if (k < byRole.length) {
        for (const size of byRole[k].sizes) walk(k + 1, new Map(sizes).set(byRole[k].role, size), promise + byRole[k].promise.get(size));
        return;
      }
      // A picture's height counts for the score too, and is not in the promise.
      if ((found && promise <= found.score && !pictured) || !inBounds(sizes)) return;
      const places = rooms.map((room, i) => bestPlace(i, sizes));
      if (places.some((each) => !each)) return;
      const score = sum(places.map((each) => each.score - each.idle)) / places.length;
      if (!found || score > found.score) found = { places, score };
    };
    walk(0, new Map(), 0);
    if (found) for (const role of roles) shareGaps(found.places, role);
    return found;
  }

  // What has one role in several fields has the smallest of its distances in all of them.
  function shareGaps(places, role) {
    const all = places.flatMap(({ picked, gaps }) => picked.map((one, i) => ({ one, gaps, i })));
    const same = all.filter(({ one }) => one.block.role === role && one.texts.length > 1);
    const least = Math.min(...same.map(({ gaps, i }) => gaps[i]));
    for (const { gaps, i } of same) gaps[i] = least;
  }

  // ─── the slide: every plan, and in it every height the seam may have ────

  let plans = told(fields, "plans");

  // A strip that was there for the logo alone goes with it, as an empty one is decoration, and
  // the words have the whole slide.
  let stripGone = false;
  function dropEmptyStrip() {
    const strip = fields.querySelector(".low.strip:empty");
    if (!strip) return;
    strip.remove();
    stripGone = true;
    plans = [{ cls: "one", seams: [section.clientHeight] }];
  }

  // A logo so wide that it would be lower than its least height beside the words of a cover has a
  // row of its own below them, and the strip the heights slides.js gives for that.
  function giveOwnRow() {
    const strip = opening && fields.querySelector(".low.strip:has(>.group)");
    const logo = strip && logos.get(strip.querySelector(":scope>.mark"));
    if (!logo || logo.low * logo.ratio <= mostBeside(strip)) return;
    strip.classList.add("under");
    plans = plans.map((plan) => ({ ...plan, seams: plan.under }));
  }

  const ownClass = fields.className;

  // Puts a plan's arrangement on the page. False where the sign has no room in it.
  function enter(plan, wrap) {
    fields.className = `${ownClass} ${plan.cls}`;
    section.classList.toggle("based", Boolean(plan.strip));
    fields.style.setProperty("--full", `${fields.clientHeight}px`);
    // The title of a comparison stands above the first head, or, in columns, above both.
    const head = fields.querySelector(":scope>.head");
    const title = fields.querySelector(".head>.large,.half.up>h2");
    if (head && title) {
      if (plan.cls === "columns") head.append(title);
      else fields.querySelector(".half.up").prepend(title);
    }
    const fits = setRows(wrap);
    if (fits) for (const block of blocks.values()) block.above = pixels(block.element, "marginTop");
    return fits;
  }

  // The first plan that holds the words at any seam, but of plans with a cost the best; one with
  // a strip for the sign only where none was found without.
  function solve(wrap = false) {
    let best = null;
    for (const plan of plans) {
      if (best && (plan.cost === undefined || plan.strip)) break;
      if (!enter(plan, wrap)) continue;
      for (const seam of plan.seams) {
        const found = solveAt(plan, seam);
        if (found && (!best || found.score > best.score)) best = found;
      }
    }
    return best;
  }

  function solveAt(plan, seam) {
    fields.style.setProperty("--seam", `${seam}px`);
    const used = [...section.querySelectorAll(".field")].filter((field) => shown(field) && blocksOf(field).length);
    const halves = used.filter((field) => field.matches(".half"));
    const groups = used.filter((field) => !field.matches(".half")).map((field) => [field]);
    if (halves.length) groups.push(halves);
    const parts = [];
    for (const group of groups) {
      // Below a large line that has to be the larger one, its size is the bound.
      const bound = parts.length && Number(fields.dataset.over) > 1 ? parts[0].places[0].picked[0].size : NO_LIMIT;
      const part = fitFields(group, bound);
      if (!part) return null;
      parts.push(part);
    }
    // A title above two columns counts half, as it is not what the slide is about.
    const words = sum(parts.map((part) => part.score * (part.places[0].room.field.matches(".head") ? 0.5 : 1)));
    // A step away from the seam this kind is known by costs .012.
    const score = words + pictureScore() - (0.012 * Math.abs(seam - plan.seams[0])) / 90 - (plan.cost || 0);
    return { plan, seam, score, parts };
  }

  // The logo of what was found gets WORDS_SIDE from the words beside it, but on cover and end. The
  // plan, the seam and the sizes stay as they are, as a slide is laid out for its words, and what
  // gives way is, in this order, the distances of a list, then the lines of the last text, which
  // breaks one earlier. False where neither helps: then the logo goes.
  function keptApart({ parts }) {
    if (opening) return true;
    for (const { places } of parts) {
      for (const one of places.filter(({ room, hit }) => (room.mark || room.air) && !room.stands && !hit)) {
        const apart = apartIn(one);
        if (!apart) return false;
        Object.assign(one, apart);
      }
      for (const role of new Set(places.flatMap(({ picked }) => picked.map(({ block }) => block.role)))) shareGaps(places, role);
    }
    return true;
  }
  function apartIn({ room, picked }) {
    const nearer = place(room, picked, WORDS_SIDE);
    if (!nearer.hit) return nearer;
    const earlier = brokenEarlier(room, picked.at(-1));
    const broken = earlier && place(room, [...picked.slice(0, -1), earlier], WORDS_SIDE);
    return broken && !broken.hit ? broken : null;
  }
  // A block whose last text ends its lines before the logo, with one line more at the most, or null.
  function brokenEarlier(room, { block, size, texts }) {
    const old = texts.at(-1);
    if (old.own || room.mark?.column) return null;
    const width = besideLogo(room, WORDS_SIDE) - block.indent * size;
    const ways = waysToBreak(block.texts.at(-1), size, width, Math.min(old.count + 1, block.lines), false);
    const [best] = ways.sort((a, b) => a.cost - b.cost);
    return best ? settingOf(block, size, [...texts.slice(0, -1), best]) : null;
  }

  // The slide that was found for signs alone, laid out once more with the name beside them. A slide is
  // laid out for its words, so the name has only the room they leave: where one of them would be
  // smaller for it, or it would not stand clear of them, the signs stay alone.
  function withNames(alone) {
    for (const [mark, picture] of named) signWithName(mark, picture);
    known.clear();
    const best = solve();
    if (best && nameStands(best) && sizesOf(best).every((size, at) => size >= sizesOf(alone)[at])) return best;
    for (const [mark, picture] of named) signAlone(mark, picture);
    known.clear();
    return alone;
  }
  function nameStands(best) {
    enter(best.plan, false);
    const inRow = [...fields.querySelectorAll(".row>.named,.strip>.named")].filter((mark) => shown(mark.parentElement));
    const isHit = best.parts.some(({ places }) => places.some(({ hit }) => hit));
    return inRow.every(shown) && !isHit && keptApart(best);
  }
  // The size of each block, in the order of the blocks, which no plan changes.
  function sizesOf({ parts }) {
    const sizes = new Map(parts.flatMap(({ places }) => places.flatMap(({ picked }) => picked.map(({ block, size }) => [block, size]))));
    return [...blocks.values()].map((block) => sizes.get(block) || 0);
  }

  // The slide laid out once more, as one that never had a logo: its words may have been smaller,
  // or have had more lines, for one that is not there now.
  function withoutLogo() {
    for (const mark of section.querySelectorAll(".mark")) mark.remove();
    known.clear();
    return solve(section.matches(".tight"));
  }

  // The height that is left for a picture whose place depends on the seam.
  function pictureScore() {
    const image = fields.querySelector(".object img,.stand .frame>img,.half.wide img");
    if (!image) return 0;
    const drawn = Math.min(image.clientHeight || 1, (image.clientWidth * image.naturalHeight) / image.naturalWidth);
    return 0.9 * Math.log(drawn / 1000);
  }

  // ─── ways out where the words do not fit ────────────────────────────────

  // First the sizes go down to 40 px, and what gets smaller may have more lines. A color that
  // carries large words alone gives way to a field that carries them all.
  function ease() {
    for (const field of section.querySelectorAll(".field[data-other]")) {
      const [color, ink] = told(field, "other");
      field.style.setProperty("--field", color);
      field.style.setProperty("--ink", ink);
    }
    known.clear();
    for (const block of blocks.values()) {
      if (block.min > SMALLEST) moreLines(block);
      block.min = SMALLEST;
    }
  }
  // Four more of large words and of items, of other small words all there is room for.
  function moreLines(block) {
    block.lines = block.large || block.items ? block.lines + 4 : 99;
    block.eased = true;
  }

  // Then margins and distances shrink by a fifth, an address may break after a slash, and words
  // that had 40 px from the start get their lines too.
  function tighten() {
    section.classList.add("tight");
    known.clear();
    for (const block of blocks.values()) {
      block.gap[0] = Math.min(0.8, block.gap[0]);
      if (!block.eased) moreLines(block);
      for (const text of block.texts) {
        text.units = text.units.flatMap(partedAtSlashes);
        measure(text.units);
      }
    }
  }
  function partedAtSlashes(unit) {
    const [node, start] = unit.from;
    if (node !== unit.to[0]) return [unit];
    let at = start;
    return unit.text.split(/(?<=[^/]\/)(?=[^/])/).map((text, i) => {
      const first = i ? { forced: false, blank: false, touches: true } : {};
      return { ...unit, ...first, from: [node, at], to: [node, (at += text.length)], text };
    });
  }

  // What does not fit is told so that it can be cut: how many words would fit at the smallest
  // size, and from which on they are too many. Small words are cut first, with the large line
  // kept, and the large one only where none of them would fit. `wide`: the first of these is a
  // word wider than its place, which no cut helps.
  function faultOf() {
    const full = [...blocks.values()].map((block) => ({ block, texts: block.texts.map((text) => ({ text, units: text.units })) }));
    const countOf = (units) => countWords(units.map(({ unit }) => unit.text).join(" "));

    // Whether the slide holds the first `most` units of these blocks. The large line is there
    // whole beside small ones that are cut, and small ones are gone beside a large one that is.
    function holds(cuts, most) {
      let left = most;
      for (const { block, texts } of full) {
        block.max = Math.min(block.max, Math.max(block.min, block.large ? 81 : 40)); // larger sizes would only take time
        if (!cuts(block)) {
          for (const { text, units } of texts) text.units = units;
          block.texts = block.large ? texts.map(({ text }) => text) : [];
          continue;
        }
        for (const { text, units } of texts) {
          text.units = units.slice(0, Math.max(0, left));
          left -= units.length;
        }
        block.texts = texts.map(({ text }) => text).filter((text) => text.units.length);
      }
      known.clear();
      return Boolean(solve(true));
    }
    function cut(cuts) {
      const theirs = full.filter(({ block }) => cuts(block));
      const units = theirs.flatMap(({ block, texts }) => texts.flatMap(
        ({ text, units: all }) => all.map((unit) => ({ unit, block, part: text.element.dataset.part })),
      ));
      if (!units.length || !holds(cuts, 0)) return null;
      let [fits, over] = [0, units.length];
      while (over - fits > 1) {
        const middle = (fits + over) >> 1;
        if (holds(cuts, middle)) fits = middle;
        else over = middle;
      }
      const from = units.slice(fits, fits + 4).map(({ unit }) => unit.text).join(" ");
      const { unit, block, part } = units[fits];
      const many = countOf(units.slice(fits)) + sum(theirs.map((one) => one.block.rest));
      const wide = (wideAt(unit, block.min) * block.min) / 100 > block.room;
      return { fits: countOf(units.slice(0, fits)), over: many, part, from, wide, parted: partedBy(unit) };
    }
    const none = { fits: 0, over: 0, part: "large", from: "", wide: false, parted: "" };
    const fault = cut((block) => !block.large) || cut((block) => block.large) || none;
    for (const { block, texts } of full) for (const { text } of texts) text.element.style.fontSize = `${block.min}px`;
    return fault;
  }

  // ─── what was found, drawn ──────────────────────────────────────────────

  function draw(best) {
    enter(best.plan, section.matches(".tight"));
    fields.style.setProperty("--seam", `${best.seam}px`);
    const parts = [];
    let [long, parted] = ["", ""];
    for (const { room, picked, gaps, hit, deep } of best.parts.flatMap((part) => part.places)) {
      if (hit) room.field.querySelector(":scope>.row>.mark").style.display = "none";
      if (deep) picked.at(-1).block.element.style.marginBottom = `${deep.toFixed(1)}px`;
      picked.forEach((one, i) => {
        const { block, size } = one;
        block.element.style.fontSize = `${size}px`;
        if (i) block.element.style.marginTop = `${between(picked[i - 1], one).toFixed(1)}px`;
        if (block.texts.length > 1) block.element.style.rowGap = `${(gaps[i] * size).toFixed(1)}px`;
        block.texts.forEach((text, k) => {
          const way = one.texts[k];
          const lines = drawText(block, text, way, size);
          if (way.own) [long, parted] = [text.units[way.own.at].text, partedBy(text.units[way.own.at])];
          parts.push({ part: text.element.dataset.part, size: way.own ? way.sizes : size, lines });
        });
      });
    }
    return { parts, long, parted };
  }

  // Replaces a text by its lines, and gives them as text.
  function drawText(block, text, way, size) {
    const { element, units } = text;
    const hang = hangOf(block, text, way);
    const lines = way.lines.map(([first, last]) => lineOf(element, units[first], units[last], last < units.length - 1));
    lines.forEach((line, i) => {
      const sizeHere = way.sizes[i];
      const start = startOf(text, line, sizeHere, i ? 0 : hang);
      if (start) line.style.insetInlineStart = `${start.toFixed(1)}px`;
      if (way.own) {
        const above = i ? (way.steps[i - 1] - text.capital * sizeHere).toFixed(1) : 0;
        line.style.cssText += `;display:block;font-size:${sizeHere}px;text-box:trim-both cap alphabetic;margin-top:${above}px`;
      }
    });
    element.replaceChildren(...lines.flatMap((line, i) => {
      if (!i || way.own) return [line];
      return [document.createElement("br"), ...(units[way.lines[i][0]].blank ? [emptyLine(size)] : []), line];
    }));
    element.style.fontSize = element === block.element ? `${size}px` : "";
    element.style.lineHeight = way.own ? 1.2 : way.leading.toFixed(3);
    if (way.own) element.style.textBox = "normal";
    return lines.map((line) => line.textContent.replace(/\u00ad/g, "") + (line.matches(".hyphen") ? "-" : ""));
  }

  function emptyLine(size) {
    const line = document.createElement("span");
    line.style.cssText = `display:block;height:${(STANZA * size).toFixed(1)}px`;
    return line;
  }

  // One line as a <span> with what is heavier, struck or a command in it.
  function lineOf(element, first, last, more) {
    const range = document.createRange();
    range.setStart(...first.from);
    range.setEnd(...last.to);
    let inside = range.cloneContents();
    let around = range.commonAncestorContainer;
    if (around.nodeType === Node.TEXT_NODE) around = around.parentNode;
    for (; around !== element; around = around.parentNode) {
      const copy = around.cloneNode(false);
      copy.append(inside);
      inside = copy;
    }
    const line = document.createElement("span");
    line.className = last.hyphen && more ? "line hyphen" : "line";
    line.append(inside);
    return line;
  }

  // How far the opening mark of a quote of several lines hangs outside the edge, so that its
  // words stand on one: at most 66 px of the margin of 80, and not at all where that is covered.
  function hangOf(block, { units }, way) {
    if (block.element.tagName !== "BLOCKQUOTE" || way.count < 2 || !/^[“„«‹»”‘'"「『]/.test(units[0].text)) return 0;
    const [node, at] = units[0].from;
    const wide = boxOf({ from: [node, at], to: [node, at + 1] }).width;
    return wide > (section.matches(".tall") && rightToLeft ? 0 : 66) ? 0 : wide;
  }

  // Where a line begins, from the edge: large letters with their ink on it and not with the
  // white their font gives them, the first line of a quote with its mark outside. A line of
  // Arabic ends its letters at the edge as it is.
  function startOf(text, line, size, hang) {
    if (!text.large || size < 64 || rightToLeft) return -hang;
    pen.font = text.font;
    const letter = [...line.textContent][hang ? 1 : 0] || "H";
    return -hang + (pen.measureText(letter).actualBoundingBoxLeft * size) / PEN;
  }

  // Two pictures side by side are as high as the lower one and stand on one line.
  function alignPictures() {
    const both = [...section.querySelectorAll(".half.upright img")];
    const height = Math.min(...both.map((image) => image.clientHeight));
    for (const image of both) Object.assign(image.style, { flex: `0 0 ${height}px`, marginTop: "auto" });
  }

  // Beside a picture that is less wide than the slide the logo takes the corner, where there is
  // room for it.
  function setCorner(plan) {
    const corner = fields.matches(".stand") && !plan.strip && fields.querySelector(".corner:not(:empty)");
    if (!corner) return;
    corner.style.display = "block";
    const image = fields.querySelector(".frame img");
    const free = image.clientWidth - Math.min(image.clientWidth, (image.clientHeight * image.naturalWidth) / image.naturalHeight);
    const isTooWide = () => free < corner.getBoundingClientRect().width + pixels(corner, "insetInlineStart") + LOGO_SIDE;
    const inCorner = named.find(([mark]) => mark.parentElement === corner);
    if (inCorner && isTooWide()) signAlone(...inCorner);
    if (isTooWide()) corner.style.display = "none";
  }

  // ─── the run ────────────────────────────────────────────────────────────

  await readLogos();
  dropEmptyStrip();
  giveOwnRow();
  for (const element of section.querySelectorAll("[data-fit]")) blocks.set(element, readBlock(element));
  let best = tooLong ? null : solve();
  if (best && named.length) best = withNames(best);
  if (!best) {
    ease();
    best = tooLong ? null : solve();
  }
  if (!best) {
    tighten();
    best = tooLong ? null : solve(true);
  }
  if (!best) {
    return { plan: "", seam: 0, parts: [], logo: false, unseen: "", tooWide, long: "", parted: "", keeps: "", fault: faultOf() };
  }
  const keeps = keeperOf(best);
  if (!keptApart(best)) best = withoutLogo();

  const { parts, long, parted } = draw(best);
  alignPictures();
  setCorner(best.plan);
  // What this plan does not draw goes, so that nobody who reads the page takes it for a part of it.
  for (const element of section.querySelectorAll(".row,.base")) if (!element.getClientRects().length) element.remove();
  for (const sign of section.querySelectorAll(".sign")) {
    parts.push({ part: "sign", size: pixels(sign, "fontSize"), lines: [sign.textContent] });
  }
  const logo = [...section.querySelectorAll(".mark")].some((mark) => mark.getClientRects().length > 0);
  return { plan: best.plan.cls, seam: best.seam, parts, logo, unseen: unseenLogo(), tooWide, long, parted, keeps, fault: null };
}

// What helps where a word is wider than its place, by what can part it.
const PARTED = {
  hyphen: "write &shy; where it may be broken",
  command: "write it shorter, or as two commands with <br> between them",
  break: "write it shorter, or break it with <br>",
};

// The words of lay()'s fault, as a part of a sentence: which words are too many and how many
// fit, so that whoever cuts them knows where. A word itself can have 60,000 letters.
function tooMany({ over, from, fits, part, wide, parted }) {
  const [first] = from.split(" ");
  if (wide) return `the word ${quoted(first)} is wider than its place at the smallest size; ${PARTED[parted]}`;
  const words = (count) => `${count} ${count === 1 ? "word" : "words"}`;
  const where = part === "large" || part === "quote" ? "on this slide" : "under this large line";
  return `${words(over)} too many, from ${quoted(from)} on; at the smallest size ${words(fits)} ${fits === 1 ? "fits" : "fit"} ${where}`;
}
const quoted = (text) => `"${cut(text, 60)}"`;

module.exports = { lay, tooMany };
