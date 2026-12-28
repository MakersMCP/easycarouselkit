"use strict";

// An .svg is read before it is drawn, whoever it is from, and the logo's parts are
// told (lib/pictures-page.js).

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { folder, svg, png, INTER, LOGO, brandFolder } = require("./kits");
const { launch } = require(path.join(LIB, "chrome"));
const { findPictures, preparePictures } = require(path.join(LIB, "pictures"));
const { readBrand } = require(path.join(LIB, "brand"));

const chrome = { skip: WITHOUT_CHROME };
let browser;
test.before(async () => {
  if (!WITHOUT_CHROME) browser = await launch();
});
test.after(() => browser && browser.close());

const NONE = { files: new Map() };
const slides = (names) => names.map((name, at) => ({
  number: at + 1, line: at + 1, kind: "picture", picture: { line: at + 1, name, alt: "", fill: false }, halves: [],
}));

// What is said of each .svg, by its name: null where it is taken.
async function judge(files) {
  const all = Object.fromEntries(Object.entries(files).map(([name, text]) => [`${name}.svg`, text]));
  const found = findPictures(slides(Object.keys(all)), { places: { first: [folder(all)], last: null } });
  assert.deepEqual(found.faults, []);
  const got = await preparePictures(browser, found, null);
  const told = Object.fromEntries(Object.keys(files).map((name) => [name, null]));
  for (const { words, slide } of got.faults) {
    const name = Object.keys(files)[slide - 1];
    assert.ok(words.startsWith(`${name}.svg `), words);
    told[name] = words.slice(name.length + 5);
  }
  return { told, got };
}
const each = (cases) => Object.fromEntries(cases.map((text, at) => [`c${at}`, text]));
const rect = '<rect width="60" height="20" fill="#c00"/>';
const data = (bytes, type) => `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;

test("an .svg that holds all it needs stays byte for byte, with the sides of its viewBox, whatever its scripts and its links would do on a page", chrome, async () => {
  const files = {
    plain: svg(rect),
    sized: svg(rect, 'width="30mm" height="1cm"'),
    both: svg(rect, 'viewBox="-5 0,600 200" width="100%" height="100%"'),
    script: svg(
      `<script>document.documentElement.remove()</script><a href="https://example.com/">${rect}</a>`,
      'viewBox="0 0 60 20" onload="alert(1)"',
    ),
    styled: svg(
      `<style>/* url(https://no.example/) @import "x" */ .a{fill:url(#g);animation:none}@media print{.a{fill:red}}</style><linearGradient id="g"><stop stop-color="#c00"/></linearGradient><rect class="a" width="60" height="20" style="fill:url('#g')"/>`,
    ),
    held: svg(
      `<image href="${data(png(8, 8), "image/png")}" width="60" height="20"/><image href="data:image/svg+xml,${encodeURIComponent(svg(rect))}" width="60" height="20"/>`,
    ),
    empty: svg("<text> \n </text><text></text>"),
  };
  const { told, got } = await judge(files);
  assert.deepEqual(told, Object.fromEntries(Object.keys(files).map((name) => [name, null])));
  const one = (name) => got.pictures.get(`${name}.svg`);
  assert.deepEqual(
    [
      one("plain").width, one("plain").height, one("both").width, one("both").height, Math.round(one("sized").width),
      Math.round(one("sized").height),
    ],
    [60, 20, 600, 200, 113, 38],
  );
  for (const [name, text] of Object.entries(files)) assert.deepEqual(
    [one(name).type, one(name).mime, one(name).bytes.toString()], ["svg", "image/svg+xml", text], name,
  );
  assert.deepEqual(
    [one("plain").edge, one("plain").flat, one("plain").clear, one("empty").clear, one("plain").file],
    ["#cc0000", true, false, true, "source/pictures/plain.svg"],
  );
});

test("one that names anything outside itself is refused, however it is written", chrome, async () => {
  const { told } = await judge(each([
    svg('<image href="https://example.com/a.png" width="9" height="9"/>'),
    svg('<image xmlns:x="http://www.w3.org/1999/xlink" x:href="photo.jpg" width="9" height="9"/>'),
    svg('<use href="other.svg#a"/>'),
    svg(`<use href="data:image/svg+xml,${encodeURIComponent(svg())}#a"/>`),
    svg('<rect width="9" height="9" fill="url( &quot;paint.svg#a&quot; )"/>'),
    svg('<rect width="9" height="9" style="mask:u\\72l(m.svg#a)"/>'),
    svg('<style>@\\69mport "a.css";</style>'),
    svg("<style>rect{fill:/* x */URL('https://example.com/p.svg#a')}</style>"),
    svg("<style>@font-face{font-family:F;src:url(f.woff2)}</style>"),
    `<?xml-stylesheet href="a.css"?>${svg()}`,
    svg('<image href="data:text/html,x" width="9" height="9"/>'),
    svg('<filter id="f"><feImage href="/a.png"/></filter>'),
  ]));
  for (const [name, why] of Object.entries(told)) assert.equal(
    why, "names a file outside itself, which no slide loads; put it into the .svg, or export it as PNG", name,
  );
});

test("one that moves is refused, by an element or by CSS", chrome, async () => {
  const { told } = await judge(each([
    svg('<rect width="60" height="20"><animate attributeName="fill" to="#000" dur="1s"/></rect>'),
    svg('<rect width="60" height="20"><set attributeName="fill" to="#000" begin="1s"/></rect>'),
    svg('<g><animateTransform attributeName="transform" type="rotate" to="9" dur="1s"/></g>'),
    svg("<style>@keyframes a{to{opacity:0}}rect{animation:a 1s infinite}</style>"),
    svg("<style>@media all{rect{animation-name:a}}</style>"),
    svg('<rect width="60" height="20" style="animation:a 1s"/>'),
  ]));
  for (const [name, why] of Object.entries(told)) assert.equal(
    why, "moves, and a slide stands still; give it without its animation, or as PNG", name,
  );
});

test("words need their font inside the file: without it, with one for another family, or under a name nobody gives, they are refused", chrome, async () => {
  const face = (name) => `<style>@font-face{font-family:"${name}";src:url(${data(fs.readFileSync(INTER), "font/woff2")})}.w{font-family:Held,serif}</style>`;
  const words = "has words in it without their font, and a picture cannot have the fonts of the slides; turn its words into outlines";
  const { told, got } = await judge({
    none: svg('<text y="15">Hopla</text>'),
    named: svg('<text y="15" font-family="Geist">Hopla</text>'),
    other: svg(`${face("Held")}<text y="15" font-family="Geist">Hopla</text>`),
    bare: svg(`${face("Held")}<text y="15"><tspan>Hopla</tspan></text>`),
    held: svg(`${face("Held")}<text y="15" class="w">Hopla</text>`),
    above: svg(`${face("Held")}<g font-family="'Held', sans-serif"><text y="15"><tspan>Hop</tspan>la</text></g>`),
    styled: svg(`${face("Held")}<text y="15" style="font: 12px held">Hopla</text>`),
  });
  assert.deepEqual(told, { none: words, named: words, other: words, bare: words, held: null, above: null, styled: null });
  // Drawn with the font it holds: not the same picture as with the stand-in.
  assert.ok(got.pictures.get("held.svg").clear);
});

test("no valid XML, no size, a side of 0, a strip, a part of a web page, a picture that is too much and copies without end are each told with what to do", chrome, async () => {
  const levels = (count) => `<defs><rect id="l0" width="1" height="1"/>${Array.from({ length: count }, (_, at) => `<g id="l${at + 1}">${`<use href="#l${at}"/>`.repeat(10)}</g>`).join("")}</defs><use href="#l${count}"/>`;
  const many = Buffer.from(png(4, 4));
  many.writeUInt32BE(9000, 16);
  many.writeUInt32BE(9000, 20);
  let nested = svg();
  for (let n = 0; n < 4; n++) nested = svg(`<image href="${data(nested, "image/svg+xml")}" width="60" height="20"/>`);
  const { told } = await judge({
    broken: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 20"><rect></svg>',
    plain: '<svg viewBox="0 0 60 20"><rect width="60" height="20"/></svg>',
    nosize: svg(rect, ""),
    percent: svg(rect, 'width="100%" height="50%"'),
    badbox: svg(rect, 'viewBox="0 0 60"'),
    zero: svg(rect, 'viewBox="0 0 60 20" width="0" height="0"'),
    strip: svg(rect, 'viewBox="0 0 420 20"'),
    pole: svg(rect, 'width="10" height="201"'),
    longest: svg(rect, 'viewBox="0 0 400 20"'),
    page: svg('<foreignObject width="60" height="20"><p xmlns="http://www.w3.org/1999/xhtml">x</p></foreignObject>'),
    pixels: svg(`<image href="${data(many, "image/png")}" width="60" height="20"/>`),
    strand: svg(`<image href="${data(png(40_000, 3), "image/png")}" width="60" height="20"/>`),
    tiff: svg(
      `<image href="${data(Buffer.from(require("./fixtures/pictures.json")["photo.tif"], "base64"), "image/tiff")}" width="60" height="20"/>`,
    ),
    inner: svg(`<image href="${data(svg('<text y="9">x</text>'), "image/svg+xml")}" width="60" height="20"/>`),
    nested,
    copies: svg(levels(4)),
    fewer: svg(levels(3)),
    itself: svg('<g id="a"><use href="#a"/><use href="#b"/></g><g id="b"><use href="#a"/><rect width="9" height="9"/></g>'),
    parts: svg("<g/>".repeat(20_001)),
    deep: svg(`${"<g>".repeat(200)}${rect}${"</g>".repeat(200)}`),
  });
  assert.deepEqual(told, {
    broken: "is no valid XML; save it anew from the program it was drawn with",
    plain: 'does not say that it is an SVG; its first tag needs xmlns="http://www.w3.org/2000/svg"',
    nosize: "says no size; give its first tag a viewBox, or a width and a height",
    percent: "says no size; give its first tag a viewBox, or a width and a height",
    badbox: "says no size; give its first tag a viewBox, or a width and a height",
    zero: "has a width or a height of 0; give its first tag those it is drawn at",
    strip: "is more than 20 times as long on one side as on the other; cut it to what it shows",
    pole: "is more than 20 times as long on one side as on the other; cut it to what it shows",
    longest: null,
    page: "holds a part of a web page (foreignObject), which a picture cannot be sure to show; export it as PNG",
    pixels: "holds a picture of 9,000 by 9,000 pixels, and a picture may have 50 million; put a smaller one into it",
    strand: "holds a picture of 40,000 by 3 pixels, and a side may have 32,000; put a smaller one into it",
    tiff: "holds a picture that is none a slide takes; export it as PNG",
    inner: "holds an .svg that has words in it without their font, and a picture cannot have the fonts of the slides; turn its words into outlines",
    nested: "holds an .svg that holds an .svg that holds an .svg that holds an .svg in an .svg in an .svg; export it as PNG",
    copies: "comes to more than 20,000 parts once all its copies (use) are drawn; export it as PNG",
    fewer: null,
    itself: null,
    parts: "comes to more than 20,000 parts once all its copies (use) are drawn; export it as PNG",
    deep: null,
  });
});

test("one made to grow as it is read does not get far: names that stand for names, copies of 10^30 parts and a pattern of brackets", chrome, async () => {
  const entities = Array.from({ length: 9 }, (_, at) => `<!ENTITY e${at + 1} "${`&e${at};`.repeat(10)}">`).join("");
  const levels = Array.from({ length: 30 }, (_, at) => `<g id="l${at + 1}">${`<use href="#l${at}"/>`.repeat(10)}</g>`).join("");
  const began = Date.now();
  const { told } = await judge({
    entities: `<!DOCTYPE svg [<!ENTITY e0 "aaaaaaaaaa">${entities}]>${svg("<desc>&e9;</desc>")}`,
    outside: `<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]>${svg(`<desc>&x;</desc>${rect}`)}`,
    copies: svg(`<rect id="l0" width="1" height="1"/>${levels}<use href="#l30"/>`),
    css: svg(`<style>${"url(".repeat(100_000)}${"/*".repeat(100_000)}</style>`),
  });
  assert.match(told.entities, /^is no valid XML/);
  assert.match(told.copies, /^comes to more than 20,000 parts/);
  assert.ok(Date.now() - began < 20_000, `${Date.now() - began} ms`);
});

// The logo as a run gets it: read by brand.js, then looked at.
async function logoOf(ask) {
  const brand = readBrand(ask, { look: (names) => new Map(names.map((name) => [name, name])) });
  const got = await preparePictures(browser, NONE, brand);
  return { ...got, notes: got.notes.map((one) => one.words), faults: got.faults.map((one) => one.words) };
}

test("a logo's parts are told by their luminances, and whether all of it is one color", chrome, async () => {
  const at = brandFolder(
    {}, { "logo-01.svg": svg('<rect width="20" height="20" fill="#1a6b45"/><circle cx="50" cy="10" r="8" fill="#1a6b45"/>') },
  );
  const { logo } = await logoOf({ brand: at });
  const [one] = logo.files;
  assert.deepEqual(
    [logo.files.length, one.file, one.mime, one.width, one.height, one.ground, one.one, one.parts.length],
    [1, "source/brand/logo-01.svg", "image/svg+xml", 60, 20, "#f6f5f1", true, 2],
  );
  assert.deepEqual(one.bytes, fs.readFileSync(path.join(at, "logo-01.svg")));
  for (const part of one.parts) assert.ok(part.length === 40 && Math.abs(part[20] - 0.112) < 0.01, String(part[20]));
  const two = (await logoOf(
    {
      brand: brandFolder(
        {},
        {
          "logo-01.svg": svg(
            '<rect width="30" height="20" fill="#000"/><rect x="30" width="25" height="20" fill="#fff"/><rect x="59" y="19" width=".4" height=".4" fill="#f00"/>',
          ),
        },
      ),
    },
  )).logo.files[0];
  assert.deepEqual([two.one, two.parts.length, two.parts[0][0], two.parts[0][39]], [false, 1, 0, 1]);
  // A shape as long as an .svg may be, and a PNG far longer.
  assert.equal(
    (await logoOf(
      { brand: brandFolder({}, { "logo-01.svg": svg('<rect width="400" height="20"/>', 'viewBox="0 0 400 20"') }) },
    )).logo.files[0].parts.length,
    1,
  );
  assert.equal((await logoOf({ logo: path.join(folder({ "l.png": png(3000, 1) }), "l.png") })).logo.files[0].parts.length, 1);
});

// Letters of straight strokes, 6 wide and 10 high, of a name in two lines.
const STROKES = {
  B: "M0 0H5V5H0V10H6V5M0 0V10", R: "M0 10V0H6V5H0L6 10", E: "M6 0H0V10H6M0 5H4", A: "M0 10 3 0 6 10M1 7H5", D: "M0 0H4L6 5 4 10H0Z",
  S: "M6 0H0V5H6V10H0", H: "M0 0V10M6 0V10M0 5H6", O: "M0 0H6V10H0Z", P: "M0 10V0H6V6H0",
};
const lettersOf = (lines, color) => lines.flatMap((line, row) => [...line].map((letter, at) =>
  `<path transform="translate(${at * 11} ${row * 16})" d="${STROKES[letter]}" fill="none" stroke="${color}" stroke-width="2"/>`)).join("");

test("a logo is a sign alone where it is at most half as wide again as high and does not look as if it held words", chrome, async () => {
  const square = 'viewBox="0 0 60 60"';
  const field = '<rect width="60" height="60" rx="14" fill="#1a6b45"/>';
  const dots = (x, y) => `<circle cx="${10 + 20 * x}" cy="${10 + 20 * y}" r="7" fill="#1a6b45"/>`;
  const name = lettersOf(["BREAD", "SHOP"], "#1a6b45");
  const cases = {
    letter: [svg(`${field}<g transform="translate(18 10) scale(4)">${lettersOf(["R"], "#fff")}</g>`, square), true],
    letters: [svg(`${field}<g transform="translate(10 18) scale(2.4)">${lettersOf(["AB"], "#fff")}</g>`, square), true, "Aspen Baker"],
    ring: [svg('<circle cx="30" cy="30" r="24" fill="none" stroke="#1a6b45" stroke-width="10"/>', square), true],
    upright: [svg('<path d="M30 0 50 40 30 60 10 40Z" fill="#1a6b45"/>', square), true],
    aired: [svg('<circle cx="100" cy="30" r="20" fill="#1a6b45"/>', 'viewBox="0 0 200 60"'), true], // by its ink, and not by its file
    dots: [svg([0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => dots(x, y))).join(""), square), true],
    bars: [svg([0, 1, 2, 3].map((at) => `<rect x="${at * 15}" y="${45 - at * 15}" width="10" height="${15 + at * 15}" fill="#1a6b45"/>`).join(""), square), true],
    colors: [svg(["#ef4444", "#f59e0b", "#10b981", "#6d28d9"].map((color, at) => `<rect x="${(at % 2) * 31}" y="${at > 1 ? 31 : 0}" width="29" height="29" fill="${color}"/>`).join(""), square), true],
    fading: [svg(`<linearGradient id="g"><stop stop-color="#f09"/><stop offset="1" stop-color="#09f"/></linearGradient>${field.replace("#1a6b45", "url(#g)")}`, square), true],
    half: [svg('<rect width="90" height="60" fill="#1a6b45"/>', 'viewBox="0 0 90 60"'), true],
    wider: [svg('<rect width="93" height="60" fill="#1a6b45"/>', 'viewBox="0 0 93 60"'), false],
    name: [svg(`<g transform="scale(1 1.4)">${name}</g>`, 'viewBox="-4 -4 60 48"'), false],
    inside: [svg(`<rect x="-4" y="-4" width="60" height="48" fill="#1a6b45"/><g transform="translate(0 4) scale(1 1.2)">${lettersOf(["BREAD", "SHOP"], "#fff")}</g>`, 'viewBox="-4 -4 60 48"'), false],
    cut: [svg(`<mask id="m"><rect x="-4" y="-4" width="60" height="48" fill="#fff"/><g transform="translate(0 4) scale(1 1.2)">${lettersOf(["BREAD", "SHOP"], "#000")}</g></mask><rect x="-4" y="-4" width="60" height="48" fill="#1a6b45" mask="url(#m)"/>`, 'viewBox="-4 -4 60 48"'), false],
  };
  // A name of few letters, or with few kinds of them, is told by how many the brand's name has.
  const three = `${field}<g transform="translate(10 21) scale(1.5)">${lettersOf(["ODA"], "#fff")}</g>`;
  const growing = [4, 6, 8].map((r, at) => `<circle cx="${10 + 19 * at}" cy="${10 + 19 * at}" r="${r}" fill="#1a6b45"/>`).join("");
  Object.assign(cases, {
    short: [svg(three, square), false, "Oda"],
    shortest: [svg(`${field}<g transform="translate(10 18) scale(2.4)">${lettersOf(["HR"], "#fff")}</g>`, square), false, "HR"],
    twoLines: [svg(`<g transform="scale(1 1.2)">${lettersOf(["BEE", "BOP"], "#1a6b45")}</g>`, 'viewBox="-4 -4 38 42"'), false, "Bee Bop"],
    fewer: [svg(growing, square), true, "Rowing Club"], // fewer shapes than the name has letters
    monogram: [svg(three, square), true, "Oslo Dance Academy"],
  });
  const told = {};
  for (const [one, [drawing, , name = "Acme"]] of Object.entries(cases)) {
    const { faults, logo } = await logoOf({ brand: brandFolder({ name }, { "logo-01.svg": drawing }) });
    assert.deepEqual(faults, [], one);
    told[one] = logo.files[0].bare;
  }
  assert.deepEqual(told, Object.fromEntries(Object.entries(cases).map(([one, [, bare]]) => [one, bare])));
});

test("a brand's .svg that no slide can have gives way to the .png beside it, which keeps its own ground; with none it is left out; and both are said", chrome, async () => {
  const words = svg('<text y="15">Hopla</text>');
  const swapped = await logoOf({ brand: brandFolder({}, { "logo-01.svg": words }) });
  assert.deepEqual(
    [swapped.faults, swapped.logo.files.map(({ file, mime, ground }) => [file, mime, ground])],
    [[], [["source/brand/logo-01.png", "image/png", "#f6f5f1"]]],
  );
  assert.deepEqual(
    swapped.notes,
    [
      "The brand's logo logo-01.svg has words in it without their font, so the slides have logo-01.png in its place, on the ground it was cut from (#f6f5f1) and on no other.",
    ],
  );
  const left = await logoOf({ brand: brandFolder({ logos: [{ ...LOGO, file: "" }] }, { "logo-01.svg": words }) });
  assert.deepEqual(
    [left.logo, left.faults, left.notes],
    [
      null, [],
      ["The brand's logo logo-01.svg has words in it without their font, so it is left out. The slides have no logo; give one as logo."],
    ],
  );
  for (const [others, said] of [[1, "and so is another"], [2, "and so are 2 others"]]) {
    const names = ["logo-01.svg", "logo-02.svg", "logo-03.svg"].slice(0, others + 1);
    const files = Object.fromEntries(names.map((name, at) => [name, svg(`<text y="15">Hopla ${at}</text>`)]));
    const all = await logoOf({ brand: brandFolder({ logos: names.map((name) => ({ ...LOGO, file: "", svg: name })) }, files) });
    assert.deepEqual(
      all.notes,
      [`The brand's logo logo-01.svg has words in it without their font, so it is left out, ${said}. The slides have no logo; give one as logo.`],
    );
  }
  const long = await logoOf({ brand: brandFolder({ logos: [{ ...LOGO, svg: "" }] }, { "logo-01.png": png(32_001, 1) }) });
  assert.deepEqual(
    long.notes, ["The brand's logo logo-01.png has 32,001 by 1 pixels, so it is left out. The slides have no logo; give one as logo."],
  );
  const empty = await logoOf({ brand: brandFolder({ logos: [{ ...LOGO, svg: "" }] }, { "logo-01.png": png(9, 9, [0, 0, 0, 0]) }) });
  assert.deepEqual(
    empty.notes, ["The brand's logo logo-01.png shows nothing, so it is left out. The slides have no logo; give one as logo."],
  );
});

test("a logo by hand that no slide can have is a fault of the call, with what to do", chrome, async () => {
  const by = async (content, name) => (await logoOf({ logo: path.join(folder({ [name]: content }), name) })).faults;
  assert.deepEqual(
    await by(svg('<text y="15">Hopla</text>'), "mark.svg"),
    [
      "The logo mark.svg has words in it without their font, and a picture cannot have the fonts of the slides; turn its words into outlines",
    ],
  );
  const whole = png(90, 90, (x, y) => [x, y, x * y, 255]);
  assert.deepEqual(
    await by(whole.subarray(0, whole.length >> 1), "mark.png"), ["The logo mark.png is cut off or no picture Chrome can draw"],
  );
  assert.equal((await logoOf({})).logo, null);
});
