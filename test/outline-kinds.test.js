"use strict";

// The kind each slide has, what it holds and how much of it (design 3, 6 and 8), its
// figure (7), and the order of its words.

const test = require("node:test");
const assert = require("node:assert/strict");
const { read, wordsOf, slides, wrong } = require("./outlines");

const reads = (cases) => {
  for (const [text, ...expected] of cases) {
    assert.equal(wrong(text), "", JSON.stringify(text));
    assert.deepEqual(slides(text), expected, JSON.stringify(text));
  }
};
const ONE = 'The whole text is one slide. A slide begins with "# " and its large line, or after a line "---"; ' +
  '"## " is one half of a comparison; ';
// The words a slide is refused with. It stands between two others, so that nothing is
// said about a text of one slide.
const refused = (text) => wrong(`# First\n---\n${text}\n\n# Last`).replace(
  /slide 2 \((\w+), line (\d+)\)/g, (all, kind, line) => `${kind} ${line - 2}`,
);

test("the kind is told by what a slide holds, the first that is true", () => {
  reads([
    ["# a\nb\nc\n\n# d\ne\nf\ng\n\n# h\ni\nj", "cover ¦ L:a ¦ l:b ¦ l:c", "text ¦ L:d ¦ l:e ¦ l:f ¦ l:g", "end ¦ L:h ¦ l:i ¦ l:j"],
    ["# a\nb\nc\nd", "text ¦ L:a ¦ l:b ¦ l:c ¦ l:d"],
    ["# a\n## b\n- c\n## d\nf", "compare ¦ L:a ¦ H:b ¦ l:c ¦ H:d ¦ l:f"],
    ["# a\n- b\n- c", "list ¦ L:a ¦ - b ¦ - c"],
    ["# a\n> b", "quote ¦ L:a ¦ Q:b"],
    ["# a\n![b](c.png)\nd", "picture ¦ L:a ¦ l:d ¦ P:c.png|b"],
    ["---\na", "text ¦ l:a"],
  ]);
  // At most 12 words in each line of an end, counted where there is no space too.
  const words = (n) => Array.from({ length: n }, () => "word").join(" ");
  assert.deepEqual([12, 13].map((n) => read(`# a\n\n# b\n${words(n)}`).slides[1].kind), ["end", "text"]);
  assert.deepEqual([12, 13].map((n) => read(`# a\n\n# ${words(n)}`).slides[1].kind), ["end", "text"]);
  assert.equal(read("# a\n\n# 長いあいだ使ってくださったみなさんに、この場を借りてお礼を申し上げます。来年もまた同じ場所で").slides[1].kind, "text");
});

test("a kind is written before the large line, in any case and with either colon, and only those eight words are one", () => {
  for (const kind of ["cover", "text", "number", "end"]) assert.deepEqual(slides(`# x\n\n# ${kind}: a`), ["cover ¦ L:x", `${kind}! ¦ L:a`]);
  reads([
    ["# TEXT : a", "text! ¦ L:a"],
    ["# Text：a", "text! ¦ L:a"],
    ["## number: 42 minutes\nof work", "number! ¦ F:|42| ¦ U:minutes ¦ l:of work"],
    ["# quote: Small, but whole\nKarin", "quote! ¦ Q:Small, but whole ¦ W:Karin"],
    ["# quote: Karin\n> a", "quote! ¦ L:Karin ¦ Q:a"],
    ["# picture: a\n![b](c.png)", "picture! ¦ L:a ¦ P:c.png|b"],
    ["# compare: a\n## b\n## c", "compare! ¦ L:a ¦ H:b ¦ H:c"],
    ["# Note: a", "cover ¦ L:Note: a"],
    ["# cover a", "cover ¦ L:cover a"],
    // Its words in the next line.
    ["# cover:\na\nb", "cover! ¦ L:a ¦ l:b"],
    ["# number:\n31 litres", "number! ¦ F:|31| ¦ U:litres"],
  ]);
  // Not in a line that is no large one.
  assert.equal(slides("# a\ntext: b")[0], "cover ¦ L:a ¦ l:text: b");
});

test("a single ## is the large line where there is no #, else a line; two are the halves of a comparison", () => {
  reads([
    ["## a\nb", "cover ¦ L:a ¦ l:b"],
    ["![a](b.png)\n## c", "picture ¦ L:c ¦ P:b.png|a"],
    ["# a\n## b\nc", "cover ¦ L:a ¦ l:b ¦ l:c"],
    ["## a\nb\n## c\n1. d\n2. e", "compare ¦ H:a ¦ l:b ¦ H:c ¦ 1.(1) d ¦ 2.(2) e"],
    ["## a\n![b](c.png)\nd\n## e\n![f](g.png)", "compare ¦ H:a ¦ l:d ¦ P:c.png|b ¦ H:e ¦ P:g.png|f"],
  ]);
  assert.equal(
    refused("a\n## b"),
    'text 1: a line stands above the "## " that is the large line here; begin the slide with "# ", or write the line under it',
  );
});

test("each kind has its bounds, and one line too many says which kind takes more", () => {
  const lines = (n, sign = "") => Array.from({ length: n }, (_, i) => `${sign}l${i}`).join("\n");
  for (const [text, most] of [
    [(n) => `# text: a\n${lines(n)}`, 4],
    [(n) => `# a\n${lines(n)}`, 4],
    [(n) => `# cover: a\n${lines(n)}`, 2],
    [(n) => `# end: a\n${lines(n)}`, 2],
    [(n) => `# number: 1\n${lines(n)}`, 2],
    [(n) => `# a\n${lines(n, "- ")}`, 7],
    [(n) => `# a\n${lines(n, "> ")}`, 4],
    [(n) => `> a\n${lines(n)}`, 2],
    [(n) => `# a\n![b](c.png)\n${lines(n)}`, 1],
    [(n) => `# a\n- b\n- c\n${lines(n)}`, 1],
    [(n) => `# a\n${lines(n)}\n- b\n- c`, 1],
    [(n) => `# a\n## b\n${lines(n)}\n## c`, 4],
    [(n) => `# a\n## b\n${lines(n, "- ")}\n## c`, 4],
    [(n) => `# a\n## b\n![c](d.png)\n${lines(n)}\n## e\n![c](d.png)`, 1],
  ]) {
    assert.equal(refused(text(most)), "", text(most));
    assert.notEqual(refused(text(most + 1)), "", text(most + 1));
  }
  assert.equal(refused(`# a\n${lines(5)}`), 'text 6: 5 lines, 4 is the most; a list begins each with "- "');
  assert.equal(
    refused(`# cover: a\n${lines(3)}`),
    'cover 4: 3 lines, 2 is the most; "text: " before the large line takes 4, or give them a slide of their own',
  );
  assert.equal(refused(`# a\n${lines(8, "- ")}`), "list 9: 8 items, 7 is the most; go on with the rest on the next slide");
  assert.equal(
    refused(`> a\n> b\n> c\n>\n> d\n> e`), "quote 6: 5 lines of a quote, 4 is the most; shorten it, or go on with it on the next slide",
  );
});

test("two things that make a kind do not stand in one slide, nor any that a written kind does not hold", () => {
  assert.equal(refused("# a\n- b\n- c\n> d"), "list 4: a list and a quote do not stand in one slide; give each a slide of its own");
  assert.equal(refused("# a\n> b\n![c](d.png)"), "quote 3: a quote and a picture do not stand in one slide; give each a slide of its own");
  assert.equal(
    refused("# a\n![b](c.png)\n## d\n## e"),
    "compare 2: a comparison and a picture do not stand in one slide; give each a slide of its own",
  );
  assert.equal(refused("# text: a\n- b\n- c"), 'text 2: "text:" takes no list; take the word away, or give the list a slide of its own');
  assert.equal(
    refused("# a\n![b](c.png)\n![d](e.png)"),
    'picture 3: 2 pictures, and a slide takes one; give each a slide of its own, or each of two a "## " with its words above it',
  );
  assert.equal(
    refused("# a\n- b\nc\n- d"),
    "list 3: a line stands between two items; write it into an item, two spaces further in than its sign, or put it above " +
      "or under the list",
  );
  assert.equal(refused("# a\nb\n> c"), "quote 2: a quote has one line above it; take the others out, or give them a slide of their own");
  assert.equal(
    refused("> a\nb\n> c"), 'quote 2: a line stands between two lines of the quote; begin it with "> " too, or write it under them',
  );
  assert.equal(
    refused("# a\nb\n## c\n## d"),
    'compare 2: a line stands between the large line and the two halves; write it under one of the "## ", or take it out',
  );
  assert.equal(
    refused("## a\n- b\n- c\nd\n## e"), 'compare 4: one half of a comparison holds lines or items, not both; begin each with "- ", or none',
  );
  assert.equal(
    refused("## a\n![b](c.png)\n## d\ne"), "compare 3: one half has a picture and the other has none; give both a picture, or both lines",
  );
  assert.equal(refused("## a\n> b\n## c"), "compare 2: a quote does not stand in one half of a comparison; give it a slide of its own");
  assert.equal(
    refused("## a\n![b](c.png)\n- d\n- e\n## f\n![b](c.png)"),
    "compare 3: one half of a comparison holds a picture or a list, not both; take one out",
  );
});

test("a written kind without what it needs says what that is", () => {
  assert.equal(refused("# list: a"), 'list 1: "list:" needs items, each a line that begins with "- "');
  assert.equal(refused("# picture: a"), 'picture 1: "picture:" needs one, alone on its line, as ![what it shows](file.png)');
  assert.equal(
    refused("# compare: a\n## b"), 'compare 1: "compare:" needs two halves; each begins with "## " and its first words, as "## Before"',
  );
  assert.equal(refused("# quote:"), 'quote 1: "quote:" needs the words that were said; write them after "> " in the next line');
  assert.equal(refused("# number:"), 'number 1: "number:" needs words after it, as "# number: 31 litres"');
  assert.equal(refused("# cover:"), 'cover 1: "cover:" needs words after it, as "# cover: Find the leak"');
});

test("a text that is one slide with too much in it, or a slide with three ##, is told first how a slide begins", () => {
  assert.equal(wrong("a\n\nb\n\nc\n\nd\n\ne"), `${ONE}slide 1 (text, line 9): 5 lines, 4 is the most; a list begins each with "- "`);
  assert.equal(
    wrong("# a\n## b\n## c\n## d"),
    `${ONE}slide 1 (compare, line 4): 3 lines with "## " stand in this slide, and a comparison has two halves; begin each slide with "# "`,
  );
  assert.match(
    wrong("# x\n\n# a\n## b\n## c\n## d"),
    /^A slide begins with "# " and its large line, or after a line "---"; "## " is one half of a comparison; slide 2/,
  );
  // Not where a card has one line that cannot be read.
  assert.equal(
    wrong("# a\n<b>c</b>"),
    "slide 1 (line 2): HTML is not read, only <br> for a new line; write the words alone, or code between two backticks",
  );
});

// ─── figures ──────────────────────────────────────────────────────────────

// A large line under "# x", as its figure in the form sign|digits|tail and its unit, or
// "" where it is no number.
const figure = (words) => {
  const [, slide] = read(`# x\n\n# ${words}\nin a day.\n\n# y`).slides;
  return slide.kind === "number" ? slides(`# x\n\n# ${words}\nin a day.\n\n# y`)[1].replace(/^number!? ¦ | ¦ l:in a day\.$/g, "") : "";
};

test("a large line that begins with a figure and up to three more words is a number, with its sign and unit in the figure", () => {
  for (const [words, expected] of [
    ["31 litres", "F:|31| ¦ U:litres"],
    ["1,200", "F:|1,200|"],
    ["1.250,50 €", "F:|1.250,50|€"],
    ["10 000 colis", "F:|10 000| ¦ U:colis"],
    ["10\u202f000 colis", "F:|10\u202f000| ¦ U:colis"],
    ["1 290 000,5 €", "F:|1 290 000,5|€"],
    ["10–12 minutes", "F:|10–12| ¦ U:minutes"],
    ["20-30 %", "F:|20-30|%"],
    ["24/7 support", "F:|24/7| ¦ U:support"],
    ["9:16", "F:|9:16|"],
    ["$1.2M saved", "F:$|1.2|M ¦ U:saved"],
    ["€ 49 a month", "F:€|49| ¦ U:a month"],
    ["-€5", "F:-€|5|"],
    ["+12 % sales", "F:+|12|% ¦ U:sales"],
    ["%40 indirim", "F:%|40| ¦ U:indirim"],
    ["≈3 days", "F:≈|3| ¦ U:days"],
    ["−18 °C", "F:−|18|°C"],
    ["21° outside", "F:|21|° ¦ U:outside"],
    ["5 ‰", "F:|5|‰"],
    ["3x faster", "F:|3|x ¦ U:faster"],
    ["2× as fast", "F:|2|× ¦ U:as fast"],
    ["100+ teams", "F:|100|+ ¦ U:teams"],
    ["10k+ users", "F:|10|k+ ¦ U:users"],
    ["16GB of RAM", "F:|16|GB ¦ U:of RAM"],
    ["5ms", "F:|5|ms"],
    ["12 km", "F:|12| ¦ U:km"],
    ["40km/h", "F:|40|km/h"],
    ["80m²", "F:|80|m²"],
    ["3万人", "F:|3|万 ¦ U:人"],
    ["31リットル", "F:|31| ¦ U:リットル"],
    ["３１リットル", "F:|３１| ¦ U:リットル"],
    ["٤٢ دقيقة", "F:|٤٢| ¦ U:دقيقة"],
    ["41 people sent code", "F:|41| ¦ U:people sent code"],
    ["31<br>litres", "F:|31| ¦ U:litres"],
  ]) assert.equal(figure(words), expected, words);
  const [, { figure: found, unit, large }] = read("# x\n\n# **31 €** *a* day\n\n# y").slides;
  assert.deepEqual(found, { line: 3, text: "31 €", runs: [{ text: "31 €", heavier: true }], sign: "", digits: "31", tail: "€" });
  assert.deepEqual(unit, { line: 3, text: "a day", runs: [{ text: "a", heavier: true }, { text: " day" }] });
  assert.equal(large, null);
});

test("a number that is a date, a step, a part, a telephone's or the start of a longer line is no figure", () => {
  for (const words of [
    "41 people sent us code", "Step 1", "1. Open the app", "1.", "2026.", "1 – Open the app", "1 in 5", "9 out of 10", "+49 89 1234567",
    "0532 123 45 67", "3つのポイント", "2026年1月", "%40'ı boş", "$9/mo", "3rd place", "1080p", "7Up", "0.3.0a", "about 20 seconds",
  ]) assert.equal(figure(words), "", words);
  // Two lines under it, and the first slide of several.
  assert.equal(read("# x\n\n# 31 litres\na\nb\n\n# y").slides[1].kind, "text");
  assert.equal(read("# 7 mistakes\na\n\n# y").slides[0].kind, "cover");
  assert.equal(read("# 7 mistakes\na").slides[0].kind, "number");
});

// The slides of a deck between a cover and an end, as their kinds and large words.
const between = (...larges) => slides(
  `# x\n\n${larges.map((words) => `# ${words}\nin a day.`).join("\n\n")}\n\n# y`,
).slice(1, -1).map((slide) => slide.replace(/ ¦ l:in a day\.$/, ""));

test("slides that begin with 1, 2, 3 are steps with a number and not figures, all of one kind", () => {
  for (const steps of [
    ["1 Open the app", "2 Print the label", "3 Drop it off"],
    ["1 App öffnen", "2 Etikett drucken", "3 Paket abgeben"],
    ["1 Uygulamayı açın", "2 Etiketi yazdırın"],
    ["1 アプリを開く", "2 ラベルを印刷する", "3 お店に出す"],
    ["1つ目のコツ", "2つ目のコツ"],
    ["1日目", "2日目"],
    ["١ افتح التطبيق", "٢ اطبع الملصق"],
    ["9 Ask", "10 Listen", "11 Write it down"],
    ["1", "2"],
    ["**1** Open", "**2** Print"],
    ["24 January", "25 January"],
  ]) assert.deepEqual(between(...steps), steps.map((words) => `text ¦ L:${words.replaceAll("**", "*")}`), steps.join());
  // The last one is no end, as the others are none, and the first no cover.
  for (const steps of [
    ["1 Open", "2 Print", "3 Drop it off"], ["1. Open", "2. Print"], ["1) Open", "2) Print"], ["1、打开", "2、打印"],
    ["1\ufe0f\u20e3 Open", "2\ufe0f\u20e3 Print"],
  ]) {
    assert.deepEqual(
      read(steps.map((words) => `# ${words}`).join("\n\n")).slides.map(({ kind }) => kind), steps.map(() => "text"), steps.join(),
    );
  }
  assert.deepEqual(slides("---\nmarp: true\n---\n## 1 Open\n\n---\n\n## **2** Print"), ["text ¦ L:1 Open", "text ¦ L:*2* Print"]);
  // What stands under them tells a kind as everywhere.
  assert.deepEqual(read("# 1 Pack\n- a\n- b\n\n# 2 Send\n> c\n\n# 3 Wait").slides.map(({ kind }) => kind), ["list", "quote", "text"]);
});

test("figures beside each other that do not count the slides stay figures, and shares and prices what they were", () => {
  const same = (...larges) => assert.deepEqual(between(...larges), larges.flatMap((words) => between(words)), larges.join());
  for (const larges of [
    ["3 releases", "26 languages", "41 people"],
    ["3 €", "4 €"],
    ["5 %", "6 %"],
    ["%5", "%6"],
    ["$1", "$2"],
    ["1GB", "2GB"],
    ["3万人", "4万人"],
    ["1.2 million", "2.2 million"],
    ["1,200 parcels", "1,201 parcels"],
    ["2 weeks", "1 week"],
    ["number: 3", "number: 4"],
    // A figure somebody named is none of the steps, and does not make its neighbour one.
    ["number: 3 releases", "4 languages"],
    ["1 in 5 people", "2 in 5"],
    ["1 von 5 Kunden", "2 von 5"],
    ["5 kişiden 1", "6 kişiden 1"],
    ["1 من 5", "2 من 5"],
  ]) same(...larges);
  // Shares at a deck's end, too.
  assert.deepEqual(read("# x\n\n# 1 in 5 people\n\n# 2 in 5").slides.map(({ kind }) => kind), ["cover", "text", "end"]);
});

test("where number: is written one or two words can stand before the figure and any after it, and the whole line where it has none", () => {
  for (const [words, expected] of [
    ["number: About 20 seconds", "B:About ¦ F:|20| ¦ U:seconds"],
    ["number: Up to 40% less paper than before in this town", "B:Up to ¦ F:|40|% ¦ U:less paper than before in this town"],
    ["number: 約20秒", "B:約 ¦ F:|20| ¦ U:秒"],
    ["number: 1 in 5", "L:1 in 5"],
    ["number: Twice as fast", "L:Twice as fast"],
    ["number: It took us 20 seconds", "L:It took us 20 seconds"],
    ["number: 1 – 5", "L:1 – 5"],
  ]) assert.equal(figure(words), expected, words);
});

test("the words of a slide are given in the order they are drawn", () => {
  const order = (text) => wordsOf(read(`# x\n\n${text}\n\n# y`).slides[1]).map((part) => part.text);
  assert.deepEqual(order("# a\nb\n- c\n- d\ne"), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(order("---\na\n> b\n>\n> c\nd\ne"), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(order("# number: About 20 seconds\na\nb"), ["About", "20", "seconds", "a", "b"]);
  assert.deepEqual(order("# a\n## b\nc\n## d\n- e\n- f"), ["a", "b", "c", "d", "e", "f"]);
});

test("every slide has every member of its shape, null or [] where there is nothing", () => {
  const members = [
    "number", "line", "kind", "written", "large", "above", "lines", "items", "ordered", "before", "figure", "unit", "quote", "who",
    "picture", "halves",
  ];
  for (const text of ["# a", "- a\n- b", "> a", "# number: 1", "![a](b.png)", "## a\n## b"]) {
    const [slide] = read(text).slides;
    assert.deepEqual(Object.keys(slide), members);
    for (const value of Object.values(slide)) assert.notEqual(value, undefined);
  }
  assert.deepEqual(
    read("# x\n- a\n- b").slides[0].items[0], { line: 2, text: "a", runs: [{ text: "a" }], mark: "-", number: null, numeral: null },
  );
  assert.deepEqual(Object.keys(read("## a\n## b").slides[0].halves[0]), ["line", "head", "lines", "items", "ordered", "picture"]);
});
