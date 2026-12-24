"use strict";

// What stands inside a line (design 3, 4, 5 and 10): heavier and struck words, commands,
// breaks, signs by name and number, characters no screen shows, and what is refused.

const test = require("node:test");
const assert = require("node:assert/strict");
const { read, slides, wrong } = require("./outlines");

// The words of a line under a large one, in the letters of outlines.js.
const line = (text) => slides(`# One\n${text}`)[0].replace(/^(?:cover|text) ¦ L:One(?: ¦ l:)?/, "");
const reads = (cases) => {
  for (const [text, expected = text] of cases) {
    assert.equal(wrong(`# One\n${text}`), "", text);
    assert.equal(line(text), expected, text);
  }
};
const refuses = (cases) => {
  for (const [text, ...patterns] of cases) {
    const { faults } = read(`# One\n${text}`);
    assert.equal(faults.length, patterns.length, `${text}: ${wrong(`# One\n${text}`)}`);
    patterns.forEach((pattern, i) => assert.match(faults[i].words, pattern, text));
  }
};

test("two stars make words heavier wherever they stand, and a single one only where it opens and closes a word", () => {
  reads([
    ["This is **really** good", "This is *really* good"],
    ["**Bold**ness", "*Bold*ness"],
    ["これは**重要**です。", "これは*重要*です。"],
    ["This is *really* good, and **this** too.", "This is *really* good, and *this* too."],
    ["\"*Never* again\", she said."],
    ["Das *beste* Brot, *ohne* Hefe"],
    ["これは*重要*です。"],
    ["这是*最重要*的一步"],
    ["이것은 *정말*로 중요합니다"],
    ["*One.* Two. *Three.*"],
    ["(*new*)"],
    ["the *p*-quantile"],
    ["¡*Ya*!"],
    ["***both***", "*both*"],
    ["**a *b* c**", "*a b c*"],
    ["***a** b*", "*a b*"],
  ]);
  // No star of theirs is left in the words.
  for (const text of [
    "**Bold**ness", "これは**重要**です。", "これは*重要*です。", "这是*最重要*的一步", "이것은 *정말*로 중요합니다", "(*new*)", "the *p*-quantile", "¡*Ya*!", "***both***",
    "**a *b* c**",
  ]) assert.doesNotMatch(read(`# One\n${text}`).slides[0].lines[0].text, /\*/, text);
  for (const [text, heavy] of [
    ["This is *really* good, and **this** too.", ["really", "this"]], ["*One.* Two. *Three.*", ["One.", "Three."]],
    ["***a** b* c", ["a b"]],
  ]) {
    assert.deepEqual(read(`# One\n${text}`).slides[0].lines[0].runs.filter((run) => run.heavier).map((run) => run.text), heavy, text);
  }
});

test("any other star is drawn as it is", () => {
  const drawn = [
    "Alle Kund*innen und Partner*innen sind willkommen.", "Für Nutzer*innen", "All *.log and *.tmp files.", "3*4 is 12 and 5*6 is 30.",
    "Ab 49 €* im Monat, 39 €* im Jahr", "*Preis inkl. MwSt. *Versand extra", "Use lib/*.js and test/*.js", "src/*test* files", "a*b*c",
    "*Kund*innen*", "2 * 3 * 4", "* a *", "src/**/*.ts and **/*.js", "**** a",
  ];
  for (const text of drawn) {
    assert.equal(wrong(`# One\n${text}`), "", text);
    const [part] = read(`# One\n${text}`).slides[0].lines;
    assert.deepEqual(part.runs, [{ text }], text);
  }
});

test("a command between backticks holds its signs as they are, by any number of backticks", () => {
  reads([
    ["Run `npm run *_x* [y] &amp; <b>` now"],
    ["``a ` b``", "`a ` b`"],
    ["`` `a` ``", "``a``"],
    ["x `` `a` `` y", "x ``a`` y"],
    ["\\``a` b", "``a` b"],
    ["`C:\\data\\`"],
    ["\\`a\\` b", "`a` b"],
  ]);
  assert.deepEqual(
    read("# One\n**`a` b** ~~c~~").slides[0].lines[0],
    {
      line: 2, text: "a b c",
      runs: [{ text: "a", heavier: true, command: true }, { text: " b", heavier: true }, { text: " " }, { text: "c", struck: true }],
    },
  );
});

test("a path of Windows keeps its backslashes outside backticks too, and a backslash of Markdown does what it did", () => {
  const drawn = [
    "C:\\_data\\[old]\\*.log",
    "It lies in C:\\_data", "Alles in D:\\_Bücher\\~alt liegt bereit.", "Dosyalar C:\\_işler\\.gizli altında.", "設定はC:\\_data\\#1にあります。",
    "\\\\server\\_share\\[old]", "\\\\?\\C:\\_data", "(C:\\_data)",
    "\u201eC:\\_data\u201c", "C:\\src\\**\\*.ts", "*neu C:\\src\\**\\a.ts", "C:\\a\\* and D:\\b\\* stay", "C:\\1\\2.txt", "C:\\_data\\",
    "C: the third way",
  ];
  for (const text of drawn) {
    assert.equal(wrong(`# One\n${text}`), "", text);
    const { slides: [slide], notes } = read(`# One\n${text}`, { lang: "en" });
    assert.deepEqual(slide.lines[0].runs, [{ text }], text);
    assert.deepEqual(notes, [], text);
  }
  reads([
    ["**C:\\_data\\**, not here", "*C:\\_data\\*, not here"],
    ["*D:\\_data\\*", "*D:\\_data\\*"],
    ["C:\\_a<br>\\_b", "C:\\_a/_b"],
    ["C:\\_data and \\_x\\_ and \\[y\\]", "C:\\_data and _x_ and [y]"],
    // One who writes them twice, as Markdown and JSON ask for, means one.
    ["C:\\\\Users\\\\hopla", "C:\\Users\\hopla"],
    ["\\\\\\\\server\\\\share", "\\\\server\\share"],
    ["abc:\\_x and 5:\\_y", "abc:_x and 5:_y"],
    ["\\\\ and \\\\*", "\\ and \\*"],
  ]);
  // The last one of a line is the path's and no break.
  assert.deepEqual(
    slides("# One\nEs liegt in C:\\data\\\nund nicht hier")[0], "cover ¦ L:One ¦ l:Es liegt in C:\\data\\ ¦ l:und nicht hier",
  );
});

test("struck words, breaks, and signs by name, by number and after a backslash", () => {
  reads([
    ["~~$99~~ $49", "~$99~ $49"],
    ["~5 minutes, a~b"],
    ["a<br>b <br/> c<BR />d", "a/b/c/d"],
    ["<br>a<br>", "a"],
    ["a&nbsp;b &amp; &lt;c&gt; &quot;d&quot;", "a\u00a0b & <c> \"d\""],
    ["Don&#39;t &#x2014; &#128640;", "Don't \u2014 🚀"],
    ["Q&A, AT&T, a & b"],
    ["\\*a\\* \\# \\> 1\\. \\~ \\| \\< \\& \\! \\[x\\] \\\\", "*a* # > 1. ~ | < & ! [x] \\"],
    ["C:\\data and \\d+"],
    ["snake_case, __init__ and max_retries"],
  ]);
  const parts = read("# One<br>two\n&shy;a&shy;b").slides[0];
  assert.equal(parts.large.text, "One\ntwo");
  assert.deepEqual(parts.large.runs, [{ text: "One" }, { break: true, text: "\n" }, { text: "two" }]);
  assert.equal(parts.lines[0].text, "a\u00adb");
});

test("rows of spaces are one, and the spaces a language sets are kept", () => {
  reads([
    ["a   b\t c", "a b c"], ["10\u202f000\u00a0€", "10\u202f000\u00a0€"], ["あ\u3000い"],
    ["**10\u202f000\u00a0€**  a", "*10\u202f000\u00a0€* a"],
  ]);
  assert.equal(line("a\u00adb \u00ad c\u00ad\u00add"), "a\u00adb c\u00add");
  assert.equal(line("a\u2060b \u2060c"), "a\u2060b c");
});

test("characters no screen shows are left out, but for a joiner and a direction mark that the words need", () => {
  assert.equal(line("a\u200bb\u202ec\u0007d\ufeffe"), "abcd e");
  assert.equal(line("a&#8203;b&#x202e;c"), "abc");
  assert.equal(line("می\u200cخواهم"), "می\u200cخواهم");
  assert.equal(line("a\u200cb"), "ab");
  // As many as there are letters written from right to left, and none without those.
  assert.equal(line("نكتب C++\u200f هنا"), "نكتب C++\u200f هنا");
  assert.equal(line("a\u200e\u200f\u200eb"), "ab");
  assert.equal(line(`ن ${"a\u200e".repeat(5)}`), "ن aaaaa");
});

test("a sign that every font has is not asked for as a colored picture, and an emoji is", () => {
  assert.equal(line("Hopla\u2122\ufe0f \u00a9\ufe0f 2026 &#174;\ufe0f"), "Hopla\u2122 \u00a9 2026 \u00ae");
  assert.equal(line("Warm \u2764\ufe0f bread"), "Warm \u2764\ufe0f bread");
});

test("a link, an address in signs, HTML and the signs of other tools are refused, each with what to do instead", () => {
  const link = /^a link is not drawn, as nobody can click on a slide; write its words or its address alone, or code between two backticks$/;
  const html = /^HTML is not read, only <br> for a new line; write the words alone, or code between two backticks$/;
  const address = /^an address between < and > is not read; write it without them$/;
  refuses([
    ["See [the review](https://example.com)", link],
    ["See [the review][1]", link],
    ["[1]: https://example.com", link],
    ["<https://example.com>", address],
    ["<me@example.com>", address],
    ...[
      "<b>a</b>", "a <div class=\"x\">", "a<sup>2</sup>", "<img src=a.png>", "a</span>", "<!DOCTYPE html>", "<hr>", "a<img src=x>",
      "a<wbr>b",
    ].map((text) => [text, html]),
    ["==a b==", /^words marked with == are not read; two stars/],
    ["a[^1]", /^a footnote is not drawn/],
    ["a :rocket:", /^an emoji written as its name between two colons is not drawn/],
    ["::right::", /^a slot of Slidev/],
    ["a &euro; b", /^a sign written as its name, between & and ;, is not read; write the sign itself$/],
    ["a &#0; b", /^a number between &# and ; stands for no sign/],
    ["a **b", /^two stars \*\* have no second two that end the heavier words/],
    ["a ~~b", /^two signs ~~ have no second two/],
    ["Karin`s", /^a backtick has no second one that ends the command; write it, or ' where it is an apostrophe$/],
    ["- [ ] a\n- [x] b", /^a box to tick is not drawn; leave the \[ \] out$/, /^a box/],
    ["- [x] a", /^a box/],
  ]);
});

test("what only looks like those is words", () => {
  reads([
    ["Array<string> and Map<b, c>"],
    ["a<b and c>d"],
    ["arr[i][j] and f(x)"],
    ["https://example.com/a_b"],
    ["at 10:30:15 :) :1:"],
    ["a == b, a==b==c"],
    ["[1] and [x]"],
    ["3 < 4 > 2"],
    ["`<b>` and `[a](b)`"],
    ["\\<b\\> \\[a\\](b)", "<b> [a](b)"],
  ]);
});
