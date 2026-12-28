"use strict";

// What a run says and writes about itself, made of a result in the contract's shape: no
// Chrome, no folder.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const lib = (name) => require(`../skills/easycarouselkit/scripts/lib/${name}`);
const { read, wordsOf } = lib("outline");
const { note } = lib("faults");
const { digest } = lib("files");
const { terminal, toJson } = lib("text");
const { altOf, facts, carouselMarkdown, summary, programOf } = lib("report");

const sum = (letter) => letter.repeat(64);
const two = (n) => String(n).padStart(2, "0");
const LICENSE = {
  family: "Geist", status: "open", name: "OFL-1.1", url: "https://openfontlicense.org/?a=1&copy;=2", maker: "The Hopla Foundry",
  from: "", free: null,
};

// All a run found and made of an outline (contract 2), with what a test changes of it.
function done(
  text,
  {
    given = {}, pdf = "text", jpg = false, more = {}, look = {}, notes = [], brand = {}, earlier = null, source = ["source/outline.md"],
    chrome = "Google Chrome 143.0.1",
  } = {},
) {
  const outline = read(text, { lang: given.lang || null });
  assert.deepEqual(outline.faults, []);
  const picturesOf = (slide) => [slide.picture, ...slide.halves.map((half) => half.picture)].filter(Boolean).map(({ name }) => name);
  const entry = (file, letter = "a") => ({ file, bytes: 81234, sha256: sum(letter) });
  const slides = outline.slides.map((slide) => ({
    number: slide.number, kind: slide.kind, ...entry(`${two(slide.number)}.png`, more.png || "abcdef"[slide.number % 6]),
    jpg: jpg ? entry(`jpg/${two(slide.number)}.jpg`) : null, lines: [{ text: "as drawn", size: 57, y: 3 }], pictures: picturesOf(slide),
    fonts: ["Geist"],
  }));
  const names = [...new Set(outline.slides.flatMap(picturesOf))];
  return {
    call: {},
    earlier,
    given,
    text,
    outline,
    brand: { logoFile: null, ...brand },
    found: {},
    set: {
      for: given.for || [], shape: "4:5", width: 1080, height: 1350, sign: given.sign || null, pdf, lang: outline.lang, dir: outline.dir,
    },
    prepared: {
      pictures: new Map(
        names.map((named) => [
          named,
          named === "gone.png" ? null : {
            named, file: `source/pictures/${named}`, bytes: Buffer.from(named), width: 1290, height: 2796,
            own: { sha256: sum("b"), width: 1290, height: 2796 },
          },
        ]),
      ),
      logo: null, keep: [],
    },
    drawn: {
      faults: [], notes: [], look: { ground: "#ffffff", ink: "#111111", color: null, theme: "light", fonts: [], logo: null, ...look },
      slides,
    },
    pdf: pdf === "none" ? null : { ...entry("carousel.pdf"), pages: slides.length, kind: pdf },
    sheets: more.sheets || [entry("sheet.jpg")],
    chrome,
    notes: [...outline.notes, ...notes],
    told: null,
    version: "0.1.0",
    files: [...slides.map(({ file, bytes, sha256 }) => ({ file, bytes, sha256 })), ...source.map((file) => entry(file))],
  };
}
const TOLD = { dir: "easycarouselkit-find-the-leak", next: null, program: "easycarouselkit" };
const LEAK = "# Find the leak\nBefore it finds **you**\n\n# 31 litres\nis what a tap loses in a day.\n\n# What you and your plumber look at\n1. Under the sink\n2. Behind the washer\n\n# Our tap\n![A **red** tap](tap.png)\n\n---\n> I ring once\n>\n> and I wait.\nIlse<br>Brandt\n\n# Ask us";

test("the alt text has the words in their order, each part ending as a sentence, then the picture's own", () => {
  assert.deepEqual(read(LEAK).slides.map(altOf), [
    "Find the leak. Before it finds you.",
    "31 litres is what a tap loses in a day.",
    "What you and your plumber look at. 1. Under the sink. 2. Behind the washer.",
    "Our tap. A red tap.",
    "I ring once and I wait. Ilse Brandt.",
    "Ask us.",
  ]);
  const one = (text) => altOf(read(text).slides[0]);
  assert.equal(one("# 肩こり\n席でできる"), "肩こり。席でできる。");
  assert.equal(
    one("# Our checkout\n## Before\n![Four pages](a.png)\n## After\n![One page](b.png)"),
    "Our checkout. Before. After. Four pages. One page.",
  );
  assert.equal(one("# Donau\u00addampf\nJa!"), "Donaudampf. Ja!");
  assert.equal(one("![](a.png)"), "");
});

test("an alt text has at most 1,000 characters and ends behind a word", () => {
  const one = (text) => altOf(read(text).slides[0]);
  const long = one(`# ${"word ".repeat(400)}`);
  assert.equal(long, `${"word ".repeat(199).trim()}...`);
  assert.ok(one(`# ${"a".repeat(3000)}`).length <= 1000);
  const thai = one(`# ${"ภาษาไทย".repeat(300)}`);
  assert.ok(thai.length > 950 && thai.length <= 1000, String(thai.length));
  assert.equal(one(`# ${"a".repeat(999)}`).length, 1000);
});

test("the items of a list are told by their numbers in the digits of the outline", () => {
  const made = facts(done("# سه جا\n\n# سه جا\n۱. زیر سینک\n۲. پشت ماشین\n\n# پایان"));
  assert.deepEqual(made.slides[1].words.slice(1), ["۱. زیر سینک", "۲. پشت ماشین"]);
});

test("carousel.json has all of a run by the names the next one reads it by, and no more of the result than that", () => {
  const made = facts(
    done(
      LEAK,
      {
        given: { for: ["linkedin"], logo: "marks/logo.svg", sign: "@tidewell", color: "#1a6b45" }, brand: { logoFile: "source/logo.svg" },
        source: ["source/outline.md", "source/logo.svg"],
      },
    ),
  );
  assert.deepEqual(
    Object.keys(made),
    [
      "kit", "version", "chrome", "call", "shape", "width", "height", "lang", "for", "look", "sign", "slides", "pictures", "pdf", "sheets",
      "source", "notes",
    ],
  );
  assert.deepEqual(
    [made.kit, made.version, made.chrome, made.shape, made.width, made.height, made.lang, made.for, made.sign],
    ["easycarouselkit", "0.1.0", "Google Chrome 143.0.1", "4:5", 1080, 1350, "en", ["linkedin"], "@tidewell"],
  );
  assert.deepEqual(made.call, { for: ["linkedin"], logo: "source/logo.svg", sign: "@tidewell", color: "#1a6b45" });
  assert.deepEqual(
    made.slides[2],
    {
      number: 3, kind: "list", file: "03.png", bytes: 81234, sha256: sum("d"), jpg: null,
      words: ["What you and your plumber look at", "1. Under the sink", "2. Behind the washer"], lines: [{ text: "as drawn", size: 57 }],
      alt: "What you and your plumber look at. 1. Under the sink. 2. Behind the washer.", pictures: [],
    },
  );
  assert.deepEqual(made.slides[3].pictures, ["tap.png"]);
  assert.deepEqual(
    made.pictures,
    [
      {
        named: "tap.png", file: "source/pictures/tap.png", bytes: 7, sha256: digest(Buffer.from("tap.png")),
        own: { sha256: sum("b"), width: 1290, height: 2796 },
      },
    ],
  );
  assert.deepEqual(made.pdf, { file: "carousel.pdf", bytes: 81234, sha256: sum("a"), pages: 6, kind: "text" });
  assert.deepEqual(made.source.map(({ file }) => file), ["source/outline.md", "source/logo.svg"]);
  assert.deepEqual(JSON.parse(toJson(made)), made);
  assert.equal(facts(done("# a", { given: { logo: "none" }, pdf: "none" })).call.logo, "none");
  assert.equal(facts(done("# a", { pdf: "none" })).pdf, null);
  assert.deepEqual(facts(done("# a\n![b](gone.png)")).pictures, []);
});

test("the notes of all steps come in one order, each once, with what the places take, and none names a folder of this computer", () => {
  const notes = [
    note("font", "The font is not here."), note("gap", "Slide 1 waits."),
    note("picture", `The picture ${path.join(process.cwd(), "shots/a.png")} was turned.`), note("font", "The font is not here."),
  ];
  const made = facts(done("# Bonjour\n\n# a", { given: { for: ["linkedin"] }, pdf: "none", notes }));
  assert.deepEqual(made.notes.map(({ about }) => about), ["gap", "places", "picture", "font", "lang"]);
  assert.equal(made.notes[2].words, `The picture ${path.join("shots", "a.png")} was turned.`);
  assert.ok(!JSON.stringify(made).includes(process.cwd()));
});

test("a change says which slides are new, which are gone, and that another Chrome drew them", () => {
  const before = (text, chrome) => {
    const { slides } = facts(done(text));
    return {
      dir: "/somewhere/easycarouselkit-old", given: "../easycarouselkit-old", chrome: chrome || "Google Chrome 143.0.1",
      slides: slides.map((slide) => ({ ...slide, sha256: digest(Buffer.from(slide.words.join("|"))) })),
    };
  };
  const now = (text, earlier) => {
    const all = done(text, { earlier });
    for (const slide of all.drawn.slides) slide.sha256 = digest(
      Buffer.from(wordsOf(all.outline.slides[slide.number - 1]).map((part) => part.text).join("|")),
    );
    return facts(all).notes.filter(({ about }) => about === "change").map(({ words }) => words);
  };
  assert.deepEqual(now("# a\n\n# b", null), []);
  assert.deepEqual(now("# a\n\n# b", before("# a\n\n# b")), ["Every slide is as it was in easycarouselkit-old."]);
  assert.deepEqual(
    now("# a\n\n# x\n\n# y", before("# a\n\n# b")),
    ["Slides 2 and 3 are new or changed since easycarouselkit-old, the others are as they were."],
  );
  assert.deepEqual(
    now("# a\n\n# x", before("# a\n\n# b\n\n# c")),
    [
      "Slide 2 is new or changed since easycarouselkit-old, the others are as they were; slides 2 and 3 of that one are not in it any more.",
    ],
  );
  assert.deepEqual(
    now("# a", before("# a\n\n# b")), ["Every slide is as it was in easycarouselkit-old; slide 2 of that one is not in it any more."],
  );
  assert.deepEqual(now("# x", before("# a")), ["No slide is as it was in easycarouselkit-old."]);
  assert.match(
    now("# a", before("# a", "Chromium 1"))[0],
    /^Every slide is as it was in easycarouselkit-old; another version of Chrome drew them, so this was told by their words and pictures\.$/,
  );
});

test("the summary names what was made, every word of every slide with its kind, what is to do, and the call for a change", () => {
  const made = facts(
    done(
      LEAK.replace("Ask us", "Ask us at [address]"),
      { given: { for: ["linkedin", "tiktok"] }, jpg: true, notes: [note("font", "The slides use Noto Sans.")] },
    ),
  );
  assert.deepEqual(summary(made, TOLD).split("\n"), [
    "6 slides of 1080 x 1350 in easycarouselkit-find-the-leak, with carousel.pdf for LinkedIn and jpg/ for TikTok.",
    "Slide 6 still holds [address]: write what belongs there and run again, or tell the person that it is missing; words that are meant so go between two backticks.",
    " 1 cover    Find the leak | Before it finds you",
    " 2 number   31 | litres | is what a tap loses in a day.",
    " 3 list     What you and your plumber look at | 1. Under the sink | 2. Behind the washer",
    " 4 picture  Our tap | (picture: tap.png)",
    " 5 quote    I ring once | and I wait. | Ilse Brandt",
    " 6 end      Ask us at [address]",
    'Another kind is written before the words, as in "# text: 31 litres".',
    'TikTok puts bars above and below slides of 1080 x 1350; "shape": "9:16" fills its screen.',
    "The slides use Noto Sans.",
    "Look at sheet.jpg before you hand the slides over.",
    'To change something, write the parameters {"carousel":"easycarouselkit-find-the-leak","outline":"<the whole outline, changed>"} to a new file and run easycarouselkit --params-once <that file>, which removes that file once it has read it.',
  ]);
  // A call that came through stdin is told the values of the next one and no command.
  assert.equal(
    summary(made, { ...TOLD, piped: true }).split("\n").at(-1),
    'To change something, make the same call with {"carousel":"easycarouselkit-find-the-leak","outline":"<the whole outline, changed>"}.',
  );
  // From carousel.json as another program reads it as well.
  assert.equal(summary(JSON.parse(toJson(made)), TOLD), summary(made, TOLD));
});

// makersmcp and its hosted service call the kit so, and hand CAROUSEL.md on as it is: the folder and the
// script are those of a server there, and mean nothing to the person who reads it.
test("CAROUSEL.md of a call that came through stdin names no folder and no command for a change", () => {
  const made = facts(done(LEAK));
  const told = { ...TOLD, dir: "/srv/jobs/8c1f/easycarouselkit", next: "/srv/jobs/8c1f/easycarouselkit-2", program: "node ../../srv/kits/easycarouselkit.js" };
  const [before, change] = carouselMarkdown(made, { ...told, piped: true }).split("## To change it\n");
  assert.equal(
    change,
    "\nThe outline is `source/outline.md`. Make the same call again with this folder, or its `carousel.json`, as `carousel`, and beside it only what is new, as `outline` with every slide in it. "
      + "Without `outline` the words are taken from `source/outline.md` as it is by then.\n",
  );
  assert.doesNotMatch(before, /srv|--params/);
  const [same, byHand] = carouselMarkdown(made, told).split("## To change it\n");
  assert.equal(same, before);
  assert.ok(byHand.includes('"carousel":"/srv/jobs/8c1f/easycarouselkit"') && byHand.includes("--params-once"));
});

// A folder made with "out": "deck.pdf" has a name by which `carousel` is taken for another file.
test("the next call told in the answer and in CAROUSEL.md is one the kit takes, whatever the folder is called", () => {
  const { build, readObject } = require("../skills/easycarouselkit/scripts/easycarouselkit.js");
  const made = facts(done("# 31 litres", { pdf: "none" }));
  for (const [dir, carousel] of [["deck.pdf", "deck.pdf/"], ["/a/site.html", "/a/site.html/"], ["posts-1.2", "posts-1.2"], ["out", "out"]]) {
    const told = { ...TOLD, dir, next: "next" };
    for (const text of [summary(made, told), summary(made, { ...told, piped: true }), carouselMarkdown(made, told)]) {
      const call = JSON.parse(/\{"carousel":.*?\}/.exec(text)[0]);
      assert.equal(build(readObject({ ...call, outline: "# 31 litres" })).carousel, carousel);
    }
  }
});

test("a single card, more slides than a place takes, several sheets and a folder given by hand each change their line", () => {
  const card = summary(facts(done("# 31 litres", { pdf: "none" })), { ...TOLD, next: "out-2", dir: "out" });
  assert.match(card, /^1 slide of 1080 x 1350 in out\.\n 1 number {3}31 \| litres\n/);
  assert.match(card, /\nLook at sheet\.jpg before you hand the slide over\.\n/);
  assert.ok(card.includes('{"carousel":"out","outline":"<the whole outline, changed>","out":"out-2"}'));
  const sheets = ["sheet.jpg", "sheet-2.jpg"].map((file) => ({ file, bytes: 1, sha256: sum("a") }));
  const many = summary(facts(done("# a\n".repeat(12), { given: { for: ["bluesky"] }, more: { sheets } })), TOLD);
  const over = "Bluesky takes 10 in one post, and these are 12: take some out, or make two carousels of them.";
  assert.ok(many.startsWith(`12 slides of 1080 x 1350 in easycarouselkit-find-the-leak, with carousel.pdf. ${over}\n  1 cover    a\n`));
  assert.equal(many.split(over).length, 2);
  assert.match(many, /\nLook at sheet\.jpg and sheet-2\.jpg before/);
});

test("nobody is told to post the PDF of a single card, which goes to LinkedIn as its picture", () => {
  const told = (words, given, pdf) => {
    const made = facts(done(words, { given: { for: ["linkedin", "instagram"], ...given }, pdf }));
    return [summary(made, TOLD), carouselMarkdown(made, TOLD)];
  };
  for (const text of told("# 31 litres", {}, "none")) assert.doesNotMatch(text, /pdf|as slides|in their order/i);
  const [, card] = told("# 31 litres", {}, "none");
  assert.match(card, /\n## How to post\n\n- LinkedIn: post the picture\.\n- Instagram: post the picture\. /);
  // One that was asked for by hand is named, and not as LinkedIn's.
  const [asked] = told("# 31 litres", { pdf: "text" }, "text");
  assert.match(asked, /^1 slide of 1080 x 1350 in \S+, with carousel\.pdf\.\n/);
  const [two] = told("# 31 litres\n\n# Ask us", {}, "text");
  assert.match(two, /^2 slides of 1080 x 1350 in \S+, with carousel\.pdf for LinkedIn\.\n/);
});

test("no name and no word adds a line to the summary or closes the code of CAROUSEL.md", () => {
  const made = facts(done("# a\nb", { notes: [note("font", "One\nline.")] }));
  const told = { ...TOLD, dir: "a`b\u202ec\nd" };
  const text = terminal(summary(made, told));
  assert.equal(text.split("\n").length, 7);
  assert.ok(text.includes('{"carousel":"a\\u0060b\\u202ec\\nd"'));
  assert.ok(carouselMarkdown(made, told).endsWith('- `{"carousel":"a\\u0060b\\u202ec\\nd","outline":"<the whole outline, changed>"}`\n'));
});

test("CAROUSEL.md says what to hand over and what to keep near its top, then notes, words with alt texts, posting, look, licenses and the call", () => {
  const look = {
    color: "#1a6b45", logo: "source/logo.svg",
    fonts: [
      { family: "Geist", weight: 700, file: "source/fonts/geist.woff2", license: LICENSE },
      { family: "Geist", weight: 450, file: "source/fonts/geist.woff2", license: LICENSE },
    ],
  };
  const made = facts(
    done(
      LEAK,
      {
        given: { for: ["tiktok", "linkedin", "facebook"], sign: "@tide_well*" }, jpg: true, look,
        source: ["source/outline.md", "source/fonts/geist.woff2"], notes: [note("font", "A note.")],
      },
    ),
  );
  const text = carouselMarkdown(made, TOLD);
  assert.deepEqual(
    text.split("\n").filter((line) => /^#{1,2} /.test(line)),
    ["# Find the leak", "## What to hand over", "## To look at", "## The slides", "## How to post", "## The look", "## To change it"],
  );
  for (const line of [
    "6 slides of 1080 x 1350, made by easycarouselkit 0.1.0. Look at `sheet.jpg` first: all slides with their numbers.",
    "- `01.png` to `06.png`, one a slide",
    "- `jpg/01.jpg` to `jpg/06.jpg`, the same as JPEG, as TikTok takes no PNG",
    "- `carousel.pdf`, all of them on 6 pages",
    "Keep `source/` to yourself: it holds what a change needs, and is no part of the carousel. There are whole font files in it, which their license may not let you pass on.",
    "- A note.",
    "### 4. picture, `04.png`",
    "- the picture `tap.png`",
    "Alt text: Our tap. A red tap.",
    "- 1\\. Under the sink",
    "- ground `#ffffff`, letters `#111111`, color `#1a6b45`, light",
    "- the logo `source/logo.svg`",
    "- the sign @tide_well\\*",
    "- Geist: an open license (OFL-1.1); made by The Hopla Foundry; <https://openfontlicense.org/?a=1&amp;copy;=2>.",
    '- `{"carousel":"easycarouselkit-find-the-leak","outline":"<the whole outline, changed>"}`',
  ]) assert.ok(text.split("\n").includes(line), line);
  assert.ok(text.indexOf("Keep `source/`") < 900);
  assert.match(text, /\n- LinkedIn: post the PDF.*\n- Facebook: it does not publish.*\n\nWhat each place takes was read on 2026-12-24 /);
});

test("CAROUSEL.md says on which slides the brand's name stands beside the logo", () => {
  const lineOf = (look) => carouselMarkdown(facts(done("# Find the leak", { look, pdf: "none" })), TOLD).split("\n").find((line) => line.startsWith("- the logo"));
  const logo = "source/brand/logo-01.svg";
  assert.equal(lineOf({ logo }), "- the logo `source/brand/logo-01.svg`");
  assert.equal(lineOf({ logo, named: [1] }), "- the logo `source/brand/logo-01.svg`, on slide 1 with the brand's name beside it");
  assert.equal(lineOf({ logo, named: [1, 8] }), "- the logo `source/brand/logo-01.svg`, on slides 1 and 8 with the brand's name beside it");
});

test("for TikTok alone its own files come first in what to hand over, and the PNGs after them", () => {
  const handed = (places) => {
    const text = carouselMarkdown(facts(done("# a\n\n# b", { jpg: true, given: { for: places } })), TOLD);
    return text.split("\n").filter((line) => /^- `(?:jpg|01|carousel)/.test(line));
  };
  assert.deepEqual(handed(["tiktok"]), [
    "- `jpg/01.jpg` to `jpg/02.jpg`, one a slide, for TikTok", "- `01.png` to `02.png`, the same as PNG, which TikTok does not take",
    "- `carousel.pdf`, all of them on 2 pages; TikTok takes no PDF either",
  ]);
  const both = handed(["tiktok", "x"]);
  assert.match(both[0], /^- `01\.png` to/);
  assert.equal(both.at(-1), "- `carousel.pdf`, all of them on 2 pages");
});

test("a JPEG made because its PNG is too large for a place is named for that place, in the answer and in CAROUSEL.md", () => {
  const all = done("# a\n\n# b", { given: { for: ["instagram", "bluesky"] }, jpg: true });
  all.drawn.slides[0].bytes = 3e6;
  all.drawn.slides[1].jpg = null;
  const made = facts(all);
  assert.match(
    summary(made, TOLD), /^2 slides of 1080 x 1350 in easycarouselkit-find-the-leak, with carousel\.pdf and jpg\/ for Bluesky\.\n/,
  );
  assert.match(summary(made, TOLD), /\n01\.png has 3 MB, and Bluesky takes 2 MB a picture; post jpg\/01\.jpg there, the same as JPEG\.\n/);
  const handed = carouselMarkdown(made, TOLD);
  assert.ok(
    handed.includes("\n- `jpg/01.jpg`, the same as JPEG for Bluesky: post this slide so there, as its PNG is larger than it takes\n"),
  );
});

test("CAROUSEL.md of a card without places, fonts and notes leaves those parts out, and says of a font by name what is known", () => {
  const text = carouselMarkdown(facts(done("# Straße", { pdf: "none" })), TOLD);
  assert.deepEqual(
    text.split("\n").filter((line) => line.startsWith("## ")), ["## What to hand over", "## The slides", "## The look", "## To change it"],
  );
  assert.match(text, /\n- `01\.png`, the slide\n/);
  assert.doesNotMatch(text, /font files/);
  const fonts = (...list) => carouselMarkdown(facts(done("# Straße", { look: { fonts: list } })), TOLD);
  assert.match(
    fonts({ family: "system-ui", weight: 700, file: null, license: null }),
    /\n- the font this computer uses for its own menus and buttons, licensed with the system\n/,
  );
  assert.match(
    fonts({ family: "Noto Sans", weight: 700, file: null, license: null }),
    /\n- Noto Sans, by its name from this computer; easycarouselkit has no license facts for it\n/,
  );
  assert.match(
    fonts({ family: "Averta", weight: 700, file: "source/fonts/a.woff2", license: null }),
    /\n- Averta; its font folder has no license facts for it\n/,
  );
  assert.match(
    fonts(
      {
        family: "Averta", weight: 700, file: "source/fonts/a.woff2",
        license: {
          ...LICENSE, family: "Averta", status: "commercial", name: "", url: "", maker: "",
          free: { family: "Mulish", from: "", license: "" },
        },
      },
    ),
    /\n- Averta: a commercial license\. A free font close to it is Mulish\.\n/,
  );
});

test("words of the slides start no Markdown of their own in CAROUSEL.md", () => {
  const text = carouselMarkdown(
    facts(done("# text: \\<!-- a\n\\[b\\](c) \\*d\\* _e f_g_h\n\\# i `| j`\n\\- k\n&amp;copy; &amp;#60;")), TOLD,
  );
  for (const line of [
    "- &lt;!-- a", "- \\[b\\](c) \\*d\\* \\_e f_g_h", "- \\# i \\| j", "- \\- k", "- &amp;copy; &amp;\\#60;",
  ]) assert.ok(text.split("\n").includes(line), line);
});

test("the program of a call for a change is the one this copy was started by", () => {
  const { NPX, quote } = lib("suggest");
  const at = (script, options) => programOf(script, { pathTo: () => "", env: {}, ...options });
  assert.equal(NPX, `npx easycarouselkit@${require("../package.json").version}`);
  assert.equal(at(""), NPX);
  assert.equal(at("/home/a/.npm/_npx/1/node_modules/.bin/easycarouselkit"), NPX);
  assert.equal(at("/srv/node_modules/easycarouselkit/skills/easycarouselkit/scripts/easycarouselkit.js"), NPX);
  assert.equal(at("/srv/node_modules/.bin/easycarouselkit", { env: { npm_command: "exec" } }), "npx easycarouselkit");
  assert.equal(at("/usr/local/bin/easycarouselkit", { pathTo: () => "/usr/local/bin/easycarouselkit" }), "easycarouselkit");
  const here = path.join(process.cwd(), "skills", "a b", "easycarouselkit.js");
  assert.equal(at(here), `node ${quote(`.${path.sep}${path.join("skills", "a b", "easycarouselkit.js")}`)}`);
  assert.equal(at(path.join(process.cwd(), "skills/easycarouselkit.js"), {}), `node .${path.sep}skills${path.sep}easycarouselkit.js`);
  assert.deepEqual(["a b", "a'b", "a\nb", "-x/$y"].map((text) => quote(text, "linux")), ["'a b'", "'a'\\''b'", "$'a\\x0ab'", "'-x/$y'"]);
  assert.deepEqual(["a b", "a$b", "a'%b", "C:/a/b.js"].map((text) => quote(text, "win32")), ['"a b"', "'a$b'", "'a''%b'", "C:/a/b.js"]);
});
