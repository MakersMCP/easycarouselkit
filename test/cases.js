"use strict";

// The call's cases, as the parameters give them; each is run through both
// readers, the parameters and the flags (build.test.js), for the same words,
// and the purity test reads them too.

const NO_OUTLINE = /^Give the outline, a file or the text itself, or --carousel with an earlier carousel, for example: /;
const PLACES = "--for takes instagram, linkedin, tiktok, x, threads, facebook or bluesky, several with commas";

// Calls build() refuses, each with these words. A third member, "params", is
// one that only the parameters can give.
const REFUSALS = [
  [{}, NO_OUTLINE],
  [{ brand: "acme" }, NO_OUTLINE],
  [
    { outline: `${"a/".repeat(2100)}b.md` },
    /^The outline takes a file whose whole path is at most 4095 bytes, the most a system takes; give one with a shorter path, as this one has 4204: /,
  ],
  [{ outline: `${"v".repeat(256)}.md` }, /^The outline's file holds a name of 259 characters, longer than the 255 a disk takes for a name/],
  [{ outline: `# ${"a".repeat(65535)}` }, /^The outline holds 65,537 bytes, and 65,536 are the most$/],
  [
    { outline: "https://example.com/slides.md" },
    /^The outline's file takes a file of this computer, and easycarouselkit loads nothing from an address: save it first and give its path, not https:/,
  ],
  [
    { outline: "a.md", brand: "https://acme.example/" },
    /^--brand takes a brand kit of this computer, .*: make a brand folder from that site with easybrandkit first, not /,
  ],
  [
    { outline: "a.md", fonts: "http://acme.example/f" },
    /^--fonts takes a font kit of this computer, .*: make a font folder from that site with easyfontkit first, not /,
  ],
  [{ outline: "a.md", logo: "https://acme.example/l.svg" }, /^--logo takes a file of this computer, /],
  ...["//", "\\\\", "https://"].map((sign) => [
    { outline: "a.md", out: `${sign}ada:word@files.example/x` }, `--out takes a folder of this computer, not ${sign}...@files.example/x`,
  ]),
  [{ outline: "a.md", out: "https://files.example/x" }, "--out takes a folder of this computer, not https://files.example/x"],
  [
    { outline: "a.md", brand: `//ada:${"word".repeat(70)}@files.example/x` },
    /^--brand holds a name of 298 characters, .*; give one with shorter names: \.\.\.@files\.example$/,
  ],
  [{ outline: "a.md", pictures: ["shots", "https://acme.example/shots"] }, /^--pictures takes a folder of this computer, /],
  [
    { outline: "a.md", brand: "b/".repeat(2040) },
    /^--brand takes a brand kit whose whole path is at most \d+ bytes, as a run reads brand\/brand\.json in it/,
  ],
  [
    { outline: "a.md", out: "o/".repeat(1920) },
    /^--out takes a folder whose whole path is at most \d+ bytes, as a run makes files up to \d+ bytes deeper in it/,
  ],
  [{ carousel: "c".repeat(300) }, /^--carousel holds a name of 300 characters/],
  // A file whose name says that it is another one, before a folder or a job is made for it.
  ...["outline.md", "old/sheet.JPG", "Carousel.json", "old\\carousel.pdf", "a.jpeg", "a.png", "a.webp", "a.svg", "a.zip", "a.html", "a.css", "a.txt"].map((name) => [
    { carousel: name }, `${name} is no earlier carousel; give the folder easycarouselkit made, or its carousel.json`,
  ]),
  ...["fonts.json", "in/Kit.ZIP", "Inter.woff2", "Inter.woff", "Inter.ttf", "Inter.otf"].map((name) => [
    { outline: "a.md", fonts: name }, `${name} is neither a font folder nor its fonts.css; give the folder easyfontkit made`,
  ]),
  // A link and a file of an earlier job by the last name in them, without what stands behind a ? or a #.
  [{ carousel: "job:7f3a/source/outline.md" }, /^job:7f3a\/source\/outline\.md is no earlier carousel; /],
  [{ carousel: "https://files.example/7f3a/sheet.jpg?at=1/2#carousel.json" }, /^https:\/\/files\.example.* is no earlier carousel; /],
  [{ outline: "a.md", fonts: "https://files.example/fonts.json?a=/fonts.css" }, /^https:.* is neither a font folder nor its fonts\.css; /],
  [{ carousel: "https://files.example/7f3a/carousel.json?a=b.md" }, /^--carousel takes an earlier carousel of this computer, /],
  [{ outline: "a.md", fonts: "https://acme.zip" }, /: make a font folder from that site with easyfontkit first, not /],
  [{ outline: "a.md", pictures: Array(41).fill("shots") }, /^--pictures takes at most 40 places, and was given 41$/],
  [{ outline: "a.md", for: "myspace" }, `${PLACES}, not myspace`],
  [{ outline: "a.md", for: "x, constructor" }, `${PLACES}, not constructor`],
  [{ outline: "a.md", for: "," }, PLACES],
  [{ outline: "a.md", for: "x,".repeat(600) }, `${PLACES}, and was given more than the 1024 bytes a list of them takes`],
  [{ outline: "a.md", for: Array(600).fill("x") }, `${PLACES}, and was given more than the 1024 bytes a list of them takes`, "params"],
  [{ outline: "a.md", shape: "16:9" }, "--shape takes 4:5, 1:1 or 9:16, not 16:9"],
  [{ outline: "a.md", theme: "blue" }, "--theme takes light or dark, not blue"],
  [{ outline: "a.md", pdf: "yes" }, "--pdf takes text, pictures or none, not yes"],
  [{ outline: "a.md", color: "green" }, "--color takes a color like #1a6b45, not green"],
  [{ outline: "a.md", ground: "#12345" }, "--ground takes a color like #1a6b45, not #12345"],
  [{ outline: "a.md", ink: "rgb(1,2,3)" }, "--ink takes a color like #1a6b45, not rgb(1,2,3)"],
  [
    { outline: "a.md", ink: "#777", ground: "#fff" },
    "--ink #777777 on --ground #ffffff reads at 4.4:1, and words need 4.5:1; give a darker or a lighter one of the two",
  ],
  [{ outline: "a.md", font: "Inter;}" }, "--font takes a font family name, like Inter"],
  [{ outline: "a.md", font: "I".repeat(101) }, "--font takes a font family name, like Inter"],
  [{ outline: "a.md", sign: "s".repeat(41) }, `--sign takes at most 40 letters, and was given 41: ${"s".repeat(41)}`],
  [{ outline: "a.md", sign: "one\ntwo" }, "--sign takes one line, such as a handle or an address, and was given several"],
  [{ outline: "a.md", sign: "\u200b" }, "--sign takes a handle or an address, or none"],
  [{ outline: "a.md", lang: "german" }, "--lang takes a language tag, such as en, de or zh-Hant, not german"],
  [{ outline: "a.md", lang: "e" }, "--lang takes a language tag, such as en, de or zh-Hant, not e"],
  // The words of an outline given as text (lib/outline.js), in one line and without those that are refused.
  [
    { outline: "# One\n\n# Two\n<b>secret</b>" },
    "slide 2 (line 4): HTML is not read, only <br> for a new line; write the words alone, or code between two backticks",
  ],
  [{ outline: "# One\n\n# Two\na\nb\nc\nd\ne" }, 'slide 2 (text, line 8): 5 lines, 4 is the most; a list begins each with "- "'],
  [
    { outline: "# One\n| secret | b |\n|---|---|\n\n# Two\n![a](/secret.png)\n<!-- secret" },
    /^slide 1 \(line 2\): a table is not drawn; say it as a list or a comparison; slide 2 \(line 6\): a picture is not taken by its whole path; .*; slide 2 \(line 7\): a comment that begins here with <!-- has no end; write --> where it ends$/,
  ],
  [{ outline: "#\n" }, 'slide 1 (text, line 1): this slide has no words; write its large line after "# ", or take the slide out'],
];

// Calls build() takes, with what is in the call beside DEFAULTS.
const TEXT = "# Find the leak\n\n# 31 litres\nis what a tap loses in a day";
const TAKEN = [
  [{ outline: "slides.md" }, { outline: { file: "slides.md" } }],
  [{ outline: TEXT }, { outline: { text: TEXT } }],
  // What begins as a slide does is the text itself; what only looks like it is a file.
  [{ outline: "# One" }, { outline: { text: "# One" } }],
  [{ outline: "1. One" }, { outline: { text: "1. One" } }],
  [{ outline: "#12-notes.md" }, { outline: { file: "#12-notes.md" } }],
  [{ outline: "2.0-launch.md" }, { outline: { file: "2.0-launch.md" } }],
  [{ outline: "One thing we learned.md" }, { outline: { file: "One thing we learned.md" } }],
  [{ carousel: "easycarouselkit-find-the-leak" }, { carousel: "easycarouselkit-find-the-leak" }],
  [
    { carousel: "old", outline: "new.md", brand: "acme", fonts: "faces", out: "next" },
    { carousel: "old", outline: { file: "new.md" }, brand: "acme", fonts: "faces", out: "next" },
  ],
  // A folder may have a dot in its name, and one written with a slash at its end is a folder.
  ...["my.carousel", "posts-1.2", "carousel.json", "old/carousel.json", "old.md/", "a.md/2", "md", ".json", "x.markdown", "posts.md?2", "job:7f3a/carousel.json", "job:7f3a", "job:7f3a/posts?a.md"].map((name) => [
    { carousel: name }, { carousel: name },
  ]),
  ...["faces", "fonts.css", "inter.4", "fonts.json/", "kit.woff2.d", "job:7f3a/fonts.css#a.json"].map((name) => [
    { outline: "a.md", fonts: name }, { outline: { file: "a.md" }, fonts: name },
  ]),
  [{ outline: "a.md", pictures: "shots" }, { outline: { file: "a.md" }, pictures: ["shots"] }],
  [{ outline: "a.md", pictures: ["shots, old", "more"] }, { outline: { file: "a.md" }, pictures: ["shots, old", "more"] }],
  [{ outline: "a.md", for: "LinkedIn, tiktok,linkedin" }, { outline: { file: "a.md" }, given: { for: ["linkedin", "tiktok"] } }],
  [
    { outline: "a.md", for: ["x", "threads, bluesky"] }, { outline: { file: "a.md" }, given: { for: ["x", "threads", "bluesky"] } },
    "params",
  ],
  [
    { outline: "a.md", shape: "9:16", theme: "Dark", pdf: "PICTURES" },
    { outline: { file: "a.md" }, given: { shape: "9:16", theme: "dark", pdf: "pictures" } },
  ],
  [
    { outline: "a.md", color: "1A6B45", ground: "fff", ink: "#111" },
    { outline: { file: "a.md" }, given: { color: "#1a6b45", ground: "#ffffff", ink: "#111111" } },
  ],
  // A color of the brand stands on what it can; only ink and ground given together are held to each other here.
  [{ outline: "a.md", color: "#fafafa", ink: "#777" }, { outline: { file: "a.md" }, given: { color: "#fafafa", ink: "#777777" } }],
  [
    { outline: "a.md", logo: "None", font: '"Inter Tight"', sign: " @acme " },
    { outline: { file: "a.md" }, given: { logo: "none", font: "Inter Tight", sign: "@acme" } },
  ],
  [
    { outline: "a.md", logo: "marks/logo.svg", sign: "none" },
    { outline: { file: "a.md" }, given: { logo: "marks/logo.svg", sign: "none" } },
  ],
  [{ outline: "a.md", lang: "ZH-hant" }, { outline: { file: "a.md" }, given: { lang: "zh-Hant" } }],
  [{ outline: "a.md", lang: "pt_br" }, { outline: { file: "a.md" }, given: { lang: "pt-BR" } }],
  [{ outline: "a.md", json: true }, { outline: { file: "a.md" }, json: true }],
];
const DEFAULTS = {
  help: false, version: false, json: false, outline: null, brand: null, fonts: null, pictures: null, carousel: null, out: null, given: {},
};

// The command line that gives the same call.
function argvOf({ outline, ...params }) {
  const flags = Object.entries(params).flatMap(([name, value]) => (value === true ? [`--${name}`] : value === false ? [] : (Array.isArray(value) ? value : [value]).map((one) => `--${name}=${one}`)));
  return [...flags, ...(outline === undefined ? [] : ["--", outline])];
}

module.exports = { REFUSALS, TAKEN, DEFAULTS, argvOf };
