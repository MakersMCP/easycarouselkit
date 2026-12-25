"use strict";

// How an outline falls into slides and their lines (design 3, 1 to 3): line breaks,
// comments, settings of another tool, where a slide begins, items, quotes, pictures, and
// what is refused as a whole.

const test = require("node:test");
const assert = require("node:assert/strict");
const { read, slides, wrong, notes } = require("./outlines");

// Each text is read as these slides, and nothing in it is refused.
const reads = (cases) => {
  for (const [text, ...expected] of cases) {
    assert.equal(wrong(text), "", JSON.stringify(text));
    assert.deepEqual(slides(text), expected, JSON.stringify(text));
  }
};
// Each text is refused with words these patterns find, one for each fault and no more.
const refuses = (cases) => {
  for (const [text, ...patterns] of cases) {
    const { faults } = read(text);
    assert.equal(faults.length, patterns.length, `${JSON.stringify(text)}: ${wrong(text)}`);
    for (const pattern of patterns) assert.match(wrong(text), pattern, JSON.stringify(text));
  }
};

test("every way a system ends a line is a line's end, and a byte order mark is none of the words", () => {
  for (const end of ["\n", "\r\n", "\r", "\u2028", "\u2029", "\v", "\f", "\u0085"]) assert.deepEqual(
    slides(`\ufeff# One${end}two${end}${end}# Three`), ["cover ¦ L:One ¦ l:two", "end ¦ L:Three"], JSON.stringify(end),
  );
  assert.equal(read("# One\r\n\r\n# Two").slides[1].line, 3);
  // One before the settings of a deck.
  assert.deepEqual(slides("\ufeff---\ntheme: a\n---\n# One"), ["cover ¦ L:One"]);
});

test("an indentation all lines share goes, up to three spaces before a sign are passed over, and four before a sign are refused", () => {
  reads([
    ["    # One\n    two\n\n    # Three", "cover ¦ L:One ¦ l:two", "end ¦ L:Three"],
    ["\t# One\n\t- a\n\t- b", "list ¦ L:One ¦ - a ¦ - b"],
    ["  # One\n   - a\n   - b\n# Two\n x", "list ¦ L:One ¦ - a ¦ - b", "end ¦ L:Two ¦ l:x"],
    // Words further in are words.
    ["# One\n      two", "cover ¦ L:One ¦ l:two"],
  ]);
  refuses([
    ["# One\n    # Two", /line 2\): four spaces or more before a sign make a block of code in Markdown; take the spaces away$/],
    ["# One\ntext\n    - a", /line 3\): four spaces/],
    ["# One\ntext\n\t> a", /line 3\): four spaces/],
  ]);
});

test("a comment is passed over, one between backticks is words, and one without an end is refused and hides nothing else", () => {
  reads([
    ["<!-- a\n# note\n-->\n# One <!-- b --> two", "cover ¦ L:One two"],
    ["# One\n`<!-- x -->`\n\\<!-- y", "cover ¦ L:One ¦ l:`<!-- x -->` ¦ l:<!-- y"],
    // A line that held nothing else is gone and no empty line: the sentence is one still.
    [
      "We looked at every flag that is in the code\n<!-- c -->\nand found many.",
      "text ¦ l:We looked at every flag that is in the code and found many.",
    ],
  ]);
  refuses([[
    "# One\n<!-- a\n\n# Two\n- b\n- c\n> d",
    /^slide 1 \(line 2\): a comment that begins here with <!-- has no end; write --> where it ends; slide 2 \(list, line 7\): a list/,
    /slide 2/,
  ]]);
});

test("settings of another tool are passed over at the top and before each slide, and named; lines that only look so are words", () => {
  const top = "\n---\n# a comment\ntheme: seriph\nfonts:\n- a\nstyle: |\n  section { x: y }\n\n---\n\n";
  const deck = `${top}# One\n\n---\nlayout: fact\n---\n\n# Two\n\n---\n\nOpen: 9 to 5\n\n---\n# Three`;
  reads([[deck, "cover ¦ L:One", "text ¦ L:Two", "text ¦ l:Open: 9 to 5", "end ¦ L:Three"]]);
  assert.deepEqual(
    notes(deck, "settings"),
    ["Settings of another tool were passed over: theme, fonts, style and layout. Colors, fonts and the shape are values of the call here."],
  );
  reads([
    // Opening hours have no name such a tool has.
    ["---\nMonday: 9 to 5\nTuesday: 9 to 6\n---\n# Two", "text ¦ l:Monday: 9 to 5 ¦ l:Tuesday: 9 to 6", "end ¦ L:Two"],
    // Without settings at the top there are none later.
    ["# One\n\n---\ntitle: x\n---\n\n# Two", "cover ¦ L:One", "text ¦ l:title: x", "end ¦ L:Two"],
  ]);
});

test("# begins a slide, a line of dashes, stars or underscores ends one, and two with nothing between make none", () => {
  reads([
    ["# One #\n# Two ##\n# C#\n# Four \\#", "cover ¦ L:One", "text ¦ L:Two", "text ¦ L:C#", "end ¦ L:Four #"],
    ["#\nonly a line\n#\tTwo", "text ¦ l:only a line", "end ¦ L:Two"],
    ["# One\n\n* * *\n___\n\n---\ntwo\n\n- - -\n\n***\n# Three", "cover ¦ L:One", "text ¦ l:two", "end ¦ L:Three"],
    ["#\u00a0One\n#\u3000Two", "cover ¦ L:One", "end ¦ L:Two"],
    ["\u200f# سفر\n\u200f- باب\n\u200f- دار", "list ¦ L:سفر ¦ - باب ¦ - دار"],
  ]);
  refuses([
    [
      "# One\n\n#\n\n# Three",
      /^slide 2 \(text, line 3\): this slide has no words; write its large line after "# ", or take the slide out$/,
    ],
    ["", /^The outline has no words; begin each slide with "# " and its large line$/],
    ["\n---\n\n", /^The outline has no words/],
  ]);
});

test("in a deck with settings a # goes on with the slide a --- began where only pictures stand above it, and nowhere else", () => {
  const settings = "---\nmarp: true\n---\n";
  reads([
    [
      `${settings}![bg right:40%](a.png)\n\n# One\n\n---\n\n![fit chart](b.png)\n\n## Two`, "picture ¦ L:One ¦ P:a.png|",
      "picture ¦ L:Two ¦ P:b.png|fit chart",
    ],
    [`${settings}words\n\n# One`, "text ¦ l:words", "end ¦ L:One"],
    ["---\n![a](a.png)\n\n# One", "picture ¦ P:a.png|a", "end ¦ L:One"],
  ]);
});

test("a heading underlined with --- or === is refused with what to write; a --- under any other line ends the slide", () => {
  const heading = new RegExp(
    'a heading underlined with --- is not read; write it in one line that begins with "# ", or, if the slide shall end here, ' +
      "leave an empty line before the ---$",
  );
  refuses([
    ["Options\n---\nmore", /^slide 1 \(line 1\): a heading/],
    ["# One\n\nOptions\n---\nmore", heading],
    [
      "# One\n\nOptions\n===\nmore",
      /^slide 2 \(line 4\): a line of === is not drawn; write the heading above it in one line that begins with "# "$/,
    ],
  ]);
  reads([
    ["# One\nOptions\n---\nmore", "cover ¦ L:One ¦ l:Options", "text ¦ l:more"],
    ["# One\n\nOptions\n---\n# Two", "cover ¦ L:One ¦ l:Options", "end ¦ L:Two"],
    ["# One\n\nOptions\nof two lines\n---\nmore", "cover ¦ L:One ¦ l:Options ¦ l:of two lines", "text ¦ l:more"],
    ["# One\n\nOptions\n---", "cover ¦ L:One ¦ l:Options"],
  ]);
  // Not by the words of the refused line.
  assert.doesNotMatch(wrong("token: x\nsecret-1\n===\nmore\n\nsecret-2\n---\nmore"), /secret/);
});

test("# without a space is drawn, and said to be no slide where it looks like one", () => {
  const said = (text) => notes(text, "words");
  assert.deepEqual(
    said("#One\ntwo\n#three\n\n＃ 四\n\n# Five"),
    ['Lines 1 and 5 begin with # and no space and were drawn so; "# " with a space begins a slide.'],
  );
  assert.deepEqual(said("# One\n#two #three"), []);
  reads([["#One\ntwo", "text ¦ l:#One ¦ l:two"]]);
});

test("lines with a sign are items where two stand in the slide or list: is written; any other stays as it is", () => {
  reads([
    ...["-", "*", "+", "•", "‣", "▪", "◦", "·"].map((sign) => [`${sign} a\n${sign} b`, "list ¦ - a ¦ - b"]),
    ["# list: One\n- a", "list! ¦ L:One ¦ - a"],
    ["# One\n- a", "cover ¦ L:One ¦ l:a"],
    ["# One\n• a", "cover ¦ L:One ¦ l:• a"],
    ["# One\n+ 4,90 € Versand", "cover ¦ L:One ¦ l:+ 4,90 € Versand"],
    // A sign that stands once under a list is a footnote's.
    ["- a\n- b\n* zzgl. 19 % MwSt.", "list ¦ - a ¦ - b ¦ l:* zzgl. 19 % MwSt."],
    ["- a\n* b\n- c", "list ¦ - a ¦ - b ¦ - c"],
    ["- a\n* b", "list ¦ - a ¦ - b"],
    ["– Hello\n– And you?", "text ¦ l:– Hello ¦ l:– And you?"],
    ["-a\n-b", "text ¦ l:-a ¦ l:-b"],
  ]);
  refuses([["- a\n-\n- c", /line 2\): an item has no words; write them, or take the line away$/]]);
});

test("numbers make a list where they go up by one or are all 1, which are then counted; the rest are lines", () => {
  reads([
    ["1) a\n2) b", "list ¦ 1)(1) a ¦ 2)(2) b"],
    ["4. a\n5. b", "list ¦ 4.(4) a ¦ 5.(5) b"],
    ["1. a\n1. b\n1. c", "list ¦ 1.(1) a ¦ 1.(2) b ¦ 1.(3) c"],
    ["٣. a\n٤. b", "list ¦ ٣.(3) a ¦ ٤.(4) b"],
    ["۹. a\n۱۰. b", "list ¦ ۹.(9) a ¦ ۱۰.(10) b"],
    ["# One\n1. a\n3. b", "cover ¦ L:One ¦ l:1. a ¦ l:3. b"],
    ["# One\n24. Januar, ab 18 Uhr\n5. Etage, links", "cover ¦ L:One ¦ l:24. Januar, ab 18 Uhr ¦ l:5. Etage, links"],
    ["# list: One\n24. Januar\n31. Januar", "list! ¦ L:One ¦ - 24. Januar ¦ - 31. Januar"],
    ["# One\n2026. a\n2027. b", "cover ¦ L:One ¦ l:2026. a ¦ l:2027. b"],
  ]);
  assert.equal(read("1. a\n2. b").slides[0].ordered, true);
  assert.equal(read("- a\n- b").slides[0].ordered, false);
});

test("a numbered list keeps the numbers that were written, and only a row of 1. is counted", () => {
  reads([
    // A number that is a part of the words, a day's or a floor's, stands in them with its dot.
    ["24. Januar: das Büro\n25. Januar: das Lager", "list ¦ - 24. Januar: das Büro ¦ - 25. Januar: das Lager"],
    ["31. Dezember\n32. Januar", "list ¦ - 31. Dezember ¦ - 32. Januar"],
    [
      "1. gün: karıştırın\n2. gün: besleyin\n3. gün: ekmek yapın",
      "list ¦ - 1. gün: karıştırın ¦ - 2. gün: besleyin ¦ - 3. gün: ekmek yapın",
    ],
    ["1. Etage links\n2. Etage rechts", "list ¦ - 1. Etage links ¦ - 2. Etage rechts"],
    ["٢٤. يناير\n٢٥. يناير", "list ¦ ٢٤.(24) يناير ¦ ٢٥.(25) يناير"],
    ["1. Tag: mischen\n2. Tag: füttern", "list ¦ - 1. Tag: mischen ¦ - 2. Tag: füttern"],
    // Steps that begin with the same word are steps.
    ["1. Add flour\n2. Add water\n3. Add salt", "list ¦ 1.(1) Add flour ¦ 2.(2) Add water ¦ 3.(3) Add salt"],
    ["1. Tag jede Datei\n2. Schick sie ab", "list ¦ 1.(1) Tag jede Datei ¦ 2.(2) Schick sie ab"],
    ["1. Kapıyı kapatın\n2. Kapıyı açın", "list ¦ 1.(1) Kapıyı kapatın ¦ 2.(2) Kapıyı açın"],
    ["1. 打开应用\n2. 打开盒子", "list ¦ 1.(1) 打开应用 ¦ 2.(2) 打开盒子"],
    ["1. Öffnen\n2. Drucken\n3. Drucken lassen", "list ¦ 1.(1) Öffnen ¦ 2.(2) Drucken ¦ 3.(3) Drucken lassen"],
    ["1) Tag eins\n2) Tag zwei", "list ¦ 1)(1) Tag eins ¦ 2)(2) Tag zwei"],
    ["7) Seven\n8) Eight", "list ¦ 7)(7) Seven ¦ 8)(8) Eight"],
    // Two hours of one day are no 24th and 25th.
    ["24. Januar, 10 Uhr\n24. Januar, 14 Uhr", "text ¦ l:24. Januar, 10 Uhr ¦ l:24. Januar, 14 Uhr"],
    ["3. kat: ofis\n3. kat: depo", "text ¦ l:3. kat: ofis ¦ l:3. kat: depo"],
    ["# list: Termine\n24. Januar, 10 Uhr\n24. Januar, 14 Uhr", "list! ¦ L:Termine ¦ - 24. Januar, 10 Uhr ¦ - 24. Januar, 14 Uhr"],
    // The first day of two months is none of them counted.
    ["1. Januar\n1. Februar", "text ¦ l:1. Januar ¦ l:1. Februar"],
    ["# list: Fällig\n1. März\n1. Juni\n1. Sept.", "list! ¦ L:Fällig ¦ - 1. März ¦ - 1. Juni ¦ - 1. Sept."],
    ["1. adım: a\n1. adım: b", "list ¦ 1.(1) adım: a ¦ 1.(2) adım: b"],
    ["1. Lauf `a`\n1. Lauf `b`", "list ¦ 1.(1) Lauf `a` ¦ 1.(2) Lauf `b`"],
    ["1. Mai buchen\n1. Maisbrot", "list ¦ 1.(1) Mai buchen ¦ 1.(2) Maisbrot"],
    // Prices have no sign of an item.
    ["3 € Kaffee\n4 € Kakao", "text ¦ l:3 € Kaffee ¦ l:4 € Kakao"],
    ["4.50 € Espresso\n5.50 € Mokka", "text ¦ l:4.50 € Espresso ¦ l:5.50 € Mokka"],
  ]);
  // Each with the digits it was written with, and a row of 1. counted in its own.
  const numerals = (text) => read(text).slides[0].items.map((item) => item.numeral);
  assert.deepEqual(numerals("۱. a\n۲. b"), ["۱", "۲"]);
  assert.deepEqual(numerals("09. a\n10. b"), ["09", "10"]);
  assert.deepEqual(numerals("१. a\n".repeat(7) + "१. b"), ["१", "२", "३", "४", "५", "६", "७", "८"]);
  assert.deepEqual(numerals("- a\n- b"), [null, null]);
});

test("an item goes on in an indented line, and one under another is refused", () => {
  reads([
    ["- a\n  b\n- c", "list ¦ - a b ¦ - c"],
    ["- a\n\n  b\n- c", "list ¦ - a/b ¦ - c"],
    ["- a  \n  b\n- c", "list ¦ - a/b ¦ - c"],
    ["- Open until\n  24. December\n- c", "list ¦ - Open until 24. December ¦ - c"],
    // One space further in is a slip.
    ["- a\n - b", "list ¦ - a ¦ - b"],
  ]);
  assert.deepEqual(
    notes("- a\n  b\n- c", "joined"),
    ["Lines 1 and 2 were joined into one, as a wrapped sentence is; a line that ends in \\ stays a line of its own."],
  );
  refuses([
    [
      "- a\n  - b\n- c",
      /line 2\): an item under an item is not drawn, as a list has one level; write it into the item above it, or as an item of its own$/,
    ],
    ["1. a\n   - b\n2. c", /line 2\): an item under an item/],
  ]);
});

test("a sentence wrapped by hand is one line again, by the rule of 40 letters and a small one after them", () => {
  const long = "We looked at every flag that is in the code";
  const [under, just] = ["We looked at every flags that is in the", "We looked at every flags that is in then"];
  assert.deepEqual([long, under, just].map((text) => text.length), [43, 39, 40]);
  reads([
    [`# One\n${long}\nand found many.`, `cover ¦ L:One ¦ l:${long} and found many.`],
    [`# One\n${long}.\nand more`, `cover ¦ L:One ¦ l:${long}. ¦ l:and more`],
    [`# One\n${long}\nAnd more`, `cover ¦ L:One ¦ l:${long} ¦ l:And more`],
    [`# One\n${long}\n\nand more`, `cover ¦ L:One ¦ l:${long} ¦ l:and more`],
    [`# One\n${long}\\\nand more`, `cover ¦ L:One ¦ l:${long} ¦ l:and more`],
    [`# One\n${long}  \nand more`, `cover ¦ L:One ¦ l:${long} ¦ l:and more`],
    [`# One\n${under}\nand more`, `cover ¦ L:One ¦ l:${under} ¦ l:and more`],
    [`# One\n${just}\nand more`, `cover ¦ L:One ¦ l:${just} and more`],
    [`# One\n${long}\nhopla.example`, `cover ¦ L:One ¦ l:${long} ¦ l:hopla.example`],
    // A small letter after the end of a sentence says nothing about the line above that.
    [`${long}\nIn Passau.\nand more`, `text ¦ l:${long} ¦ l:In Passau. ¦ l:and more`],
    // Once one line was wrapped, the others of its paragraph were as well.
    [
      `# One\n${long}\nand every setting that the servers have got\nIn Passau.`,
      `cover ¦ L:One ¦ l:${long} and every setting that the servers have got In Passau.`,
    ],
    [`- ${long}\nand found many\n- b`, `list ¦ - ${long} and found many ¦ - b`],
    [`> ${long}\n> and found many`, `quote ¦ Q:${long} and found many`],
    [`${long.replace("every", "**every**")}\nand found many`, `text ¦ l:${long.replace("every", "*every*")} and found many`],
    // A large line is one line.
    [`# ${long}\nand found many`, `cover ¦ L:${long} ¦ l:and found many`],
  ]);
  assert.deepEqual(
    notes(`# One\n${long}\nand found\n\n${long}\nand more\n${long}`, "joined"),
    ["These lines were joined into one each, as wrapped sentences are: 2 to 3 and 5 to 6. A line that ends in \\ stays a line of its own."],
  );
});

test("a quote has its lines, an empty > between them, and who said it in its last line with a dash or under it", () => {
  reads([
    ["> a\n> b\nName", "quote ¦ Q:a ¦ Q:b ¦ W:Name"],
    [">a\n>\n>\n> b\n>", "quote ¦ Q:a ¦ Q: ¦ Q:b"],
    ...["—", "–", "―", "--"].map((dash) => [`> a\n> ${dash} Name`, `quote ¦ Q:a ¦ W:${dash} Name`]),
    ["> a\n>\n> - Name\nJob", "quote ¦ Q:a ¦ W:Name ¦ W:Job"],
    ["> a\n- Name", "quote ¦ Q:a ¦ W:Name"],
    // Two voices, and one alone.
    ["> — a\n> — b", "quote ¦ Q:— a ¦ Q:— b"],
    ["> — a", "quote ¦ Q:— a"],
    // "more than" is no quote.
    ["# One\n>50 % of all\n>=3 a day", "cover ¦ L:One ¦ l:>50 % of all ¦ l:>=3 a day"],
    ["> a\n>50 % of all", "quote ¦ Q:a ¦ Q:50 % of all"],
  ]);
  refuses([
    [
      `# One\n> [!NOTE]${"\n> a".repeat(6)}`,
      /^slide 1 \(line 2\): a note box is not drawn; write its words as lines, without the ">" before them$/,
    ],
    [
      "> a\n> > b",
      /line 2\): a heading, a table, a block of code or a second ">" is not read in a quote; write its words alone after "> "$/,
    ],
    ["> a\n> # b", /line 2\): a heading/],
  ]);
});

test("a picture's name is all between the brackets, or up to \"fill\"", () => {
  const picture = (text, options) => read(`# One\n\n${text}`, options).slides[0].picture;
  for (const [text, name, fill = false] of [
    ["![a](b.png)", "b.png"],
    ["![a]( shots/b (1).png )", "shots/b (1).png"],
    ['![a](b c.png "fill")', "b c.png", true],
    ["![a](b.png 'Fill')", "b.png", true],
    ["![a](b.png “fill”)", "b.png", true],
    ["![a](<b c.png>)", "b c.png"],
    ['![a](<b c.png> "fill")', "b c.png", true],
    ["![a](b%20c%C3%A4.png)", "b cä.png"],
    ["![a](100%.png)", "100%.png"],
    ["![a](100% a%20b.png)", "100% a b.png"],
    ["![a](b%FF.png)", "b%FF.png"],
    ["![a](b\\_c.png)", "b_c.png"],
    ["![a](shots\\b.png)", "shots/b.png"],
    ["![a](./b.png)", "b.png"],
    ["![a](b\u202fPM.png)", "b\u202fPM.png"],
    // A bracket with no partner that the name goes on after, or that is written as a sign of the name.
    ["![a](b).png)", "b).png"],
    ["![a](b 1) c.png)", "b 1) c.png"],
    ['![a](shots/b).png "fill")', "shots/b).png", true],
    ["![a](b (1)).png)", "b (1)).png"],
    ["![a](b.png\\).png)", "b.png).png"],
    ["![a](b\\(.png)", "b(.png"],
    ["![a](<b.png).png>)", "b.png).png"],
    ["![a](b%29.png)", "b).png"],
  ]) {
    assert.deepEqual(picture(text), { line: 3, name, alt: "a", fill }, text);
    assert.equal(wrong(`# One\n\n${text}`), "", text);
  }
  assert.equal(picture("![A **red** door &amp; a wall](b.png)").alt, "A red door & a wall");
});

test("a picture that is not a file inside the folders of the call is refused with what to do", () => {
  const web = /: a picture is not loaded from an address; save it, write its file's name here and give the folder it is in as pictures$/;
  const whole = /line 2\): a picture is not taken by its whole path; write its file's name here/;
  const beside = new RegExp(
    String.raw`line 2\): a picture stands alone on its line, as !\[what it shows\]\(file\.png\); ` +
      "give the words beside it, or a second picture, a line of their own$",
  );
  refuses([
    ...[
      "https://example.com/a.png", "//example.com/a.png", "www.example.com/a.png", "data:image/png;base64,AAAA",
    ].map((name) => [`# One\n![a](${name})`, web]),
    ...[
      "/home/a.png", "C:\\a.png", "c:/a.png", "~/a.png", "\\\\host\\a.png", "file:///a.png", "%2Fa.png",
    ].map((name) => [`# One\n![a](${name})`, whole]),
    ...[
      "../a.png", "b/../../a.png", "..\\a.png", "%2E%2E/a.png",
    ].map((name) => [`# One\n![a](${name})`, /line 2\): a picture's name with "\.\." in it leads out of its folder/]),
    ...["", " ", ".", "shots/", '"fill"', "<>"].map((name) => [
      `# One\n![a](${name})`, /line 2\): a picture names no file; write its name between the round brackets/,
    ]),
    ['# One\n![a](b.png "A door")', /line 2\): after a picture's name only "fill" can stand/],
    ...[
      "![a](b.png) words", "words ![a](b.png)", "![a](b.png) ![c](d.png)", "[![a](b.png)](https://example.com)", "![a](b.png", "![[b.png]]",
      "![a](b.png) (words)", "![a](b.png) and c.png)", "![a](b) (c.png)", "![a](b) words)", "![a](b) c.png) d.png)",
    ].map((text) => [`# One\n${text}`, beside]),
  ]);
  assert.doesNotMatch(wrong("# One\n![a](https://example.com/secret.png)"), /example|secret/);
});

test("Marp's own words are left out of a picture's words in a deck with settings, and only there", () => {
  const settings = "---\nmarp: true\n---\n";
  const alt = (words, deck = true) => read(`${deck ? settings : ""}# One\n![${words}](a.png)`).slides[0].picture.alt;
  assert.equal(alt("bg right:40% A door"), "A door");
  assert.equal(alt("A door w:600"), "A door");
  assert.equal(alt("bg fit"), "");
  assert.equal(alt("fit for winter"), "fit for winter");
  assert.equal(alt("bg right:40% A door", false), "bg right:40% A door");
});

test("a block of code, a table and a deeper heading are refused once each, by what they are and never by their words", () => {
  refuses([
    [
      "# One\n```js\n# secret\n- a\n```\ntwo",
      /^slide 1 \(line 2\): a block of code is not drawn; a short command stands in a line between two backticks$/,
    ],
    ["# One\n~~~~\n~~~\n# secret", /line 2\): a block of code/],
    ["# One\n| secret | b |\n|---|---|\n| 1 | 2 |\ntwo", /^slide 1 \(line 2\): a table is not drawn; say it as a list or a comparison$/],
    ["# One\nsecret | b\n--- | ---\n1 | 2", /line 2\): a table/],
    [
      "# One\n### secret",
      new RegExp(
        String.raw`^slide 1 \(line 2\): a heading with ### or more is not read; "# " begins a slide, ` +
          '"## " one half of a comparison, and any other line stands without a sign$',
      ),
    ],
    ["# One\n##", /line 2\): a "## " has no words; one half of a comparison begins with them, as "## Before"$/],
  ]);
  // A shorter row of the signs does not end it.
  assert.equal(read("# One\n~~~~\n~~~\n# secret").slides.length, 1);
  reads([
    ["# One\n```npm test```\na | b", "cover ¦ L:One ¦ l:`npm test` ¦ l:a | b"],
  ]);
});

// ─── slides that say their own number ─────────────────────────────────────

const numbering = (lines) => new RegExp(
  `(?:^|; )${lines} number the slides themselves, as "Slide 1" or "1/7" does, and that would be drawn: ` +
    `take it out and write each slide's own large line after "# "; the kit knows a cover, a list and an end by their form$`,
);

test("an outline whose slides begin with their own number, as chats write them, is refused with the lines", () => {
  refuses([
    ["# Slide 1: Cover\nFind the leak\n\n# Slide 2\nWater runs down.\n\n# Slide 3: CTA\nAsk us", numbering("Lines 1, 4 and 7")],
    ["**Slide 1 (Cover)**\nFind the leak\n\n---\n\n**Slide 2:** Water runs down.", numbering("Lines 1 and 6")],
    ["## Slide 1 of 7\nFind the leak\n\n---\n\n## Slide 2 of 7\nWater runs down.", numbering("Lines 1 and 6")],
    ["# cover: Slide 1\nFind the leak\n\n# text: SLIDE 02 | Hook\nWater runs down.", numbering("Lines 1 and 4")],
    ["## cover: Slide 1\nFind the leak\n\n---\n\n## text: Slide 2\nWater runs down.", numbering("Lines 1 and 6")],
    ["# 🎬 Slide 1 – Hook\na\n\n# 🎬 Slide 2 — Problem\nb", numbering("Lines 1 and 4")],
    ["# [Slide 1/3]\na\n\n# [Slide 2/3]\nb\n\n# c", numbering("Lines 1 and 4")],
    ["# Page 1\na\n\n# Page 2\nb", numbering("Lines 1 and 4")],
    [
      "# Folie 1: Titel\nDas Leck finden\n\n# Folie 2 von 3\nWasser läuft nach unten.\n\n# Folie 3\nFragen Sie uns",
      numbering("Lines 1, 4 and 7"),
    ],
    ["# 1. Folie: Titel\nDas Leck finden\n\n# 2. Folie\nWasser läuft nach unten.", numbering("Lines 1 and 4")],
    ["# Slayt 1: Kapak\nKaçağı bulun\n\n# Slayt 2\nSu aşağı akar.", numbering("Lines 1 and 4")],
    ["# 1. SLAYT\nKaçağı bulun\n\n# 2. slayt - Liste\nSu aşağı akar.", numbering("Lines 1 and 4")],
    ["1. Sayfa: Kapak\nKaçağı bulun\n\n---\n\n2. Sayfa: Liste\nSu aşağı akar.", numbering("Lines 1 and 6")],
    ["# スライド1：表紙\n水漏れを見つける\n\n# スライド2\n水は下へ流れます。", numbering("Lines 1 and 4")],
    ["# 1枚目：表紙\n水漏れを見つける\n\n# 2枚目\n水は下へ流れます。", numbering("Lines 1 and 4")],
    ["# 第1页\n找到漏水\n\n# 第 2 页：清单\n水往低处流。", numbering("Lines 1 and 4")],
    ["# 슬라이드 1\n누수 찾기\n\n# 슬라이드 2: 목록\n물은 아래로 흐른다.", numbering("Lines 1 and 4")],
    ["# الشريحة ١: الغلاف\nابحث عن التسرب\n\n# الشريحة ٢\nالماء ينزل.", numbering("Lines 1 and 4")],
    ["# Слайд 1\nНайдите течь\n\n# Слайд 2 из 5\nВода бежит вниз.", numbering("Lines 1 and 4")],
    ["# Diapositive 1 : titre\na\n\n# Diapositive 2\nb", numbering("Lines 1 and 4")],
  ]);
  // As a thread counts its posts, where the count is this deck's.
  refuses([
    ["# 1/3 Find the leak\n\n# (2/3) Wasser läuft\n\n# 3/3", numbering("Lines 1, 3 and 5")],
    ["# ١/٢\nابحث\n\n# ٢/٢\nالماء", numbering("Lines 1 and 4")],
  ]);
  // Never by their words.
  assert.doesNotMatch(wrong("# Slide 1: secret\n\n# Slide 2: secret"), /secret/);
});

test("such lines in a text without a sign that begins a slide are told with how one begins", () => {
  const one = /^The whole text is one slide\. A slide begins with "# "/;
  refuses([
    ["**Slide 1**\nFind the leak\n\n**Slide 2**\nAsk us", one, numbering("Lines 1 and 4")],
    ["Slide 1: Find the leak\nSlide 2: Ask us", one, numbering("Lines 1 and 2")],
    ["# Find the leak\n## Slide 1: Cover\na\n## Slide 2: List\nb", one, numbering("Lines 2 and 4")],
    ["# Mein Karussell\n\nFolie 1: Das Leck finden\n\nFolie 2: Fragen Sie uns", one, numbering("Lines 3 and 5")],
  ]);
});

test("a single slide begun with its sign is told what is wrong with it first, and then how more slides begin", () => {
  const items = "\n- b".repeat(8);
  const begins = 'a slide begins with "# " and its large line, or after a line "---"';
  assert.equal(wrong(`# A${items}`), `slide 1 (list, line 9): 8 items, 7 is the most; go on with the rest on the next slide; ${begins}`);
  assert.equal(
    wrong("# A\nb\n\nc\n![x](beside.jpg)"),
    `slide 1 (picture, line 4): 2 lines beside a picture, 1 is the most; put the others on a slide of their own; ${begins}`,
  );
  // Behind the last of several, and once.
  const two = wrong("# a [x](y)\n- a\n- b\n![p](p.png)\nl\nm");
  assert.equal(two.split(begins).length, 2, two);
  assert.ok(two.endsWith(begins), two);
  // Behind what the slide holds too much of, and not behind how a line of it is written.
  const link = wrong(`# A${items}\n[Read more](https://hopla.example)`);
  assert.ok(link.includes(`go on with the rest on the next slide; ${begins}`), link);
  assert.equal(link.split(begins).length, 2, link);
  // Without the sign, or with "## " under it, it reads as a text that was meant to have more.
  for (const text of ["a\nb\nc\nd\ne\nf", "# Why\na line\n## What went wrong\nb\n## What we did\nc"]) {
    assert.match(wrong(text), /^The whole text is one slide\. A slide begins with "# "/, text);
  }
  // What is wrong with one of several slides stands alone.
  assert.equal(wrong(`# A\n\n# B${items}`), "slide 2 (list, line 11): 8 items, 7 is the most; go on with the rest on the next slide");
});

test("words about slides are words, and so is a single line with its number", () => {
  const taken = (text) => assert.equal(wrong(text), "", text);
  for (const text of [
    "# Slide decks are dead\na\n\n# Slide shows, too\nb",
    "# Slide 1: Cover\na\n\n# Water runs down\nb",
    // About the slides of somebody's talk, not of this deck.
    "# How a talk begins\n\n# Slide 1: the hook\na\n\n# Slide 2: the problem\nb",
    "# Slide 1 is where people leave\na\n\n# Slide 2 is where they stay\nb",
    "# Folie 1 ist die wichtigste\na\n\n# Folie 2 liest kaum jemand\nb",
    "# Folien sind tot\na\n\n# 2 Folien reichen\nb",
    "# Slayt 1 her şeydir\na\n\n# Slayt 2 okunmaz\nb",
    "# スライド1で決まる\na\n\n# スライド2は読まれない\nb",
    "# Slide 3\na\n\n# Slide 1\nb",
    // Shares, and not of the slides there are.
    "# 1/5 of all mail\na\n\n# 2/5 of all calls\nb",
    "# Step 1: Open\na\n\n# Step 2: Print\nb",
    "# Dia 1: chegada\na\n\n# Dia 2: praia\nb",
    "# C: the third way\na\n\n# D: the fourth\nb",
    // One slide about the parts of a deck.
    "# How I build a deck\nSlide 1: the hook\nSlide 2: the problem\nSlide 3: the proof",
    "# How I build a deck\n- Slide 1: the hook\n- Slide 2: the problem",
    "- Slide 1: the hook\n- Slide 2: the problem",
    "# Wie ich baue\n1. Folie: der Haken\n2. Folie: das Problem",
  ]) taken(text);
});

test("more than 35 slides and more than 40 pictures are refused, and what comes after them is not read", () => {
  assert.equal(wrong("# a\n".repeat(35)), "");
  assert.equal(wrong("# a\n".repeat(1036)), "The outline has 1,036 slides, 35 is the most; take some out, or make two carousels of them");
  assert.equal(read("# a\n".repeat(1036)).slides.length, 35);
  const pair = (a, b) => `# x\n## a\n![a](${a}.png)\n## b\n![b](${b}.png)\n`;
  const pictures = (n) => Array.from({ length: n / 2 }, (_, i) => pair(2 * i, 2 * i + 1)).join("");
  assert.equal(wrong(pictures(40)), "");
  assert.equal(wrong(pictures(40) + pair(1, 2)), "");
  assert.equal(wrong(pictures(42)), "The outline names 42 pictures, 40 is the most; take some out, or make two carousels of them");
});
