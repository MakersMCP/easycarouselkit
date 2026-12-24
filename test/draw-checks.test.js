"use strict";

// The checks of a finished slide (lib/page.js inspect) against slides on which one thing
// went wrong after they were laid out. Each names the slide and what is wrong on it.

const assert = require("node:assert/strict");
const test = require("node:test");
const { WITHOUT_CHROME } = require("./helpers");
const { HOPLA, close, jobOf, open, picture, planted, slidesDrawn, withLetters } = require("./draw-helpers");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const TEXT = "# text: Water finds a way\nA pipe that drips is heard at night.\n";
const PICTURE = "# picture: Our workshop\n![A wall of tools](wall.png)\nOpen on Saturdays\n";
const LIST = "# list: Three rules\n1. Look first\n2. Then cut\n3. Then paint\n";
const NAME = { logo: null };
const wall = [["wall.png", picture("wall.png", 1600, 1000)]];

// What the one slide of an outline is refused with once this code ran on it, or "".
async function refusal(outline, code, options = {}) {
  const drawn = slidesDrawn(jobOf(outline, { sign: "@hopla", pictures: outline === PICTURE ? wall : [], ...options }), planted(code));
  return drawn.then(
    ({ faults }) => JSON.stringify(faults.map(({ words }) => words)),
    ({ message }) => message,
  );
}

// Each: what went wrong, the outline, the code that does it, and what is said of it.
const large =
  'const large = section.querySelector(".large"), line = section.querySelector("[data-part=line]"); ' +
  'const field = large && large.closest(".field")';
const cover = (color, where) =>
  `section.insertAdjacentHTML("beforeend", '<div style="position:absolute;${where};background:${color}"></div>')`;

const faults = (cases) => async () => {
  for (const [what, outline, code, said, options] of cases) {
    const got = await refusal(outline, `${large}; ${code}`, options);
    assert.match(got, said, `${what}: ${got}`);
    assert.match(
      got,
      /^Slide 1 \(\w+\) did not come out right: .* That is a fault of easycarouselkit or of a font, not of your words$/,
      what,
    );
  }
};

test("slides nothing went wrong on pass, at each shape", chrome, async () => {
  for (const outline of [TEXT, PICTURE, LIST]) {
    for (const shape of ["4:5", "1:1", "9:16"]) assert.equal(await refusal(outline, "", { shape }), "[]", outline.slice(0, 9) + shape);
  }
  assert.equal(await refusal(TEXT, "", { ...NAME, sign: null }), "[]");
  // The numbers of a list are asked for as they were written.
  assert.equal(await refusal("# list: Two rules\n09. Look first\n10. Then cut\n", ""), "[]");
  // The place of an upright picture is as wide as the slide, and the name stands in it beside the picture.
  const upright = [["wall.png", picture("wall.png", 585, 1266)]];
  const seen = 'if (!section.querySelector(".corner .mark.word")) throw new Error("another look")';
  assert.equal(
    await refusal(PICTURE.replace("Open on Saturdays\n", ""), seen, { ...NAME, sign: null, shape: "9:16", pictures: upright }),
    "[]",
  );
});

// Where the first font there is was made for Arabic, a line has the height that font asks for.
test("letters that stand higher than the box of their line pass, as those of an Arabic font do", chrome, async (t) => {
  const nowhere = { family: "Hopla Nowhere", weight: 400, strong: 700 };
  const brand = { fonts: { ...HOPLA.fonts, title: nowhere, body: nowhere, faces: [] } };
  const outline = "# list: خمسة أماكن\n- أسفل مغسلة الحمام\n- خلف الغسالة\n";
  // Such a word is one whose box begins below the upper fifth of its capitals.
  const code =
    "const high = wordsDrawn(section).some(({ own, base, capital }) => own.getClientRects()[0].top > base - capital * 0.8); " +
    'if (!high) throw new Error("no such letters")';
  const got = await refusal(outline, code, { brand, lang: "ar", dir: "rtl", shape: "1:1" });
  if (/no such letters|no font here has/.test(got)) {
    return t.skip("no font of this computer has Arabic letters that stand higher than their line");
  }
  assert.equal(got, "[]");
});

test(
  "a word that is covered, cut, see-through or too pale is found, whoever its parents are",
  chrome,
  faults([
    [
      "a band drawn over the foot of the words",
      TEXT,
      cover("#ffffff", "left:0;right:0;top:0;height:60%"),
      /lies under something that is drawn over it/,
    ],
    ["hidden from the pointer and from the eye", TEXT, 'large.style.clipPath = "inset(0 0 0 60%)"', /is hidden/],
    [
      "a ground that is nobody's parent",
      TEXT,
      "const ink = getComputedStyle(large).color; " +
        'field.insertAdjacentHTML("afterbegin", `<div style="position:absolute;inset:0;background:${ink}"></div>`); ' +
        'large.style.position = "relative"',
      /has a contrast of 1:1/,
    ],
    [
      "an ink that is nearly the ground",
      TEXT,
      'line.closest(".field").style.color = "#777777"; line.closest(".field").style.background = "#888888"; line.style.color = "#777777"',
      /has a contrast of 1\.\d:1/,
    ],
    ["see-through by an element around it", TEXT, 'section.querySelector(".fields").style.opacity = "0.5"', /is see-through/],
    ["cut by an element around it", TEXT, 'large.style.overflow = "hidden"; large.style.height = "40px"', /is cut off/],
    ["on a picture", TEXT, 'field.style.backgroundImage = "linear-gradient(red, red)"', /stands on a picture/],
    [
      "on a photo",
      PICTURE,
      'const photo = section.querySelector("img:not(.mark)").getBoundingClientRect(), own = large.getBoundingClientRect(); ' +
        'field.style.zIndex = "9"; field.style.position = "relative"; field.style.background = "none"; ' +
        "large.style.transform = `translateY(${photo.top + 200 - own.top}px)`",
      /"Our" stands on a picture/,
    ],
    ["on a color that is see-through", TEXT, 'field.style.background = "rgb(255 74 28 / 0.5)"', /see-through/],
  ]),
);

test(
  "a word outside of the space its slide has for it, or too small, is found",
  chrome,
  faults([
    ["out of the slide", TEXT, 'large.style.transform = "translateX(900px)"', /runs out of the slide/],
    [
      "too near the top",
      TEXT,
      "large.style.transform = `translateY(${-large.getBoundingClientRect().top + 20}px)`",
      /stands too near the top/,
    ],
    ["too near the foot", TEXT, 'section.querySelector(".sign").style.transform = "translateY(75px)"', /stands too near the foot/],
    [
      "under the words of the place",
      TEXT,
      'section.querySelector(".sign").style.transform = "translateY(120px)"',
      /stands too near the foot/,
      { shape: "9:16" },
    ],
    [
      "under the buttons of the place",
      TEXT,
      'section.querySelector(".sign").style.transform = "translateX(760px)"',
      /where the buttons of the place are/,
      { shape: "9:16" },
    ],
    ["smaller than words may be", TEXT, 'line.style.fontSize = "36px"', /is 36 px large, and 40 is the least/],
    [
      "a sign smaller than one may be",
      TEXT,
      'section.querySelector(".sign").style.fontSize = "30px"',
      /is 30 px large, and 33 is the least/,
    ],
  ]),
);

test(
  "lines that run into each other are found",
  chrome,
  faults([
    [
      "two lines of two parts",
      "# text:\nA pipe that drips is heard at night.\n\nA pipe that drips is not cheap.",
      'const [one, other] = section.querySelectorAll("[data-part=line],[data-part=large]"); ' +
        "const foot = (part) => part.getBoundingClientRect().bottom; " +
        "other.style.transform = `translateY(${foot(one) - foot(other)}px)`",
      /run into each other/,
    ],
    [
      "two lines of one part",
      "# text: Water finds a way out of every pipe we ever laid",
      'large.querySelectorAll(".line").forEach((one, at) => (one.style.top = `${-at * 90}px`))',
      /run into each other/,
    ],
  ]),
);

test(
  "the words are those of the outline, each once, whole and in their order of numbers",
  chrome,
  faults([
    ["one is missing", TEXT, "line.remove()", /"A pipe that drips is heard at " is missing/],
    ["one stands there twice", TEXT, "line.after(line.cloneNode(true))", /stands on it twice/],
    ["one is another", TEXT, 'large.innerHTML = "Water found a way"', /"Water found a way" is not in the outline.*is missing/],
    ["one is broken", TEXT, 'large.innerHTML = "Water fi<br>nds a way"', /a word is broken between "Water fi" and "nds a way"/],
    [
      "one is broken by its place",
      TEXT,
      'large.innerHTML = "Water finds a way"; large.style.cssText += ";width:250px;word-break:break-all;white-space:normal"',
      /is broken over two lines/,
    ],
    ["a number is wrong", LIST, 'section.querySelectorAll("li>b")[2].textContent = "4"', /the numbers are 1, 2, 4 and not 1, 2, 3/],
    ["the sign is gone", TEXT, 'section.querySelector(".sign").remove()', /the sign "@hopla" is not there once/],
    [
      "a sign nobody gave",
      TEXT,
      'line.closest(".field").insertAdjacentHTML("beforeend", `<div class="sign">@else</div>`)',
      /a sign stands on it that nobody gave|"@else"/,
      { sign: null },
    ],
    [
      "another name",
      TEXT,
      'section.querySelector(".mark").textContent = "Hoppla"',
      /the brand's name is not as it is written/,
      { ...NAME, sign: null },
    ],
    [
      "a sign that closes begins a line",
      "# text: 水漏れを、床に届く前に見つける",
      'large.innerHTML = "水漏れを<br>、床に届く前に見つける"',
      /begins with a sign that closes/,
      { lang: "ja", brand: { fonts: withLetters("Hopla Gothic") } },
    ],
  ]),
);

test(
  "a picture or a logo that did not come, or not as it is, is found",
  chrome,
  faults([
    [
      "it did not come",
      PICTURE,
      'const one = section.querySelector("img:not(.mark)"); one.removeAttribute("src")',
      /shows 1 pictures and not its 1|did not come/,
    ],
    ["it is not there", PICTURE, 'section.querySelector("img:not(.mark)").remove()', /it shows 0 pictures and not its 1/],
    [
      "its bytes are none",
      PICTURE,
      'const one = section.querySelector("img:not(.mark)"); one.src = "data:image/png;base64,AAAA"; await one.decode().catch(() => {})',
      /did not come/,
    ],
    [
      "it is out of shape",
      PICTURE,
      'const one = section.querySelector("img:not(.mark)"); one.style.cssText += ";object-fit:fill;width:300px;height:300px"',
      /is drawn out of shape/,
    ],
    ["it lies under a field", PICTURE, cover("#ff4a1c", "left:0;right:0;top:0;height:300px"), /the picture .* lies under something/],
    [
      "the logo is another file",
      TEXT,
      'const one = section.querySelector(".mark"); ' +
        'one.outerHTML = `<img class="mark" src="data:image/png;base64,AAAA" style="width:50px;height:50px">`; ' +
        'await section.querySelector(".mark").decode().catch(() => {})',
      /the logo did not come/,
    ],
    [
      "the logo has no ink",
      TEXT,
      'const one = section.querySelector(".mark"); const look = "display:block;width:50px;height:50px"; ' +
        'one.outerHTML = `<i class="mark mono" style="${look};background:currentColor;mask-image:url(nothing.svg)"></i>`',
      /the logo did not come/,
    ],
    ["the slide is larger than its picture", TEXT, 'section.style.height = "1400px"', /does not have the size of its picture/],
  ]),
);

test("all slides that came out wrong are counted, and what the person can put right goes first", chrome, async () => {
  const code = `if (section.querySelector(".large").textContent.includes("Water")) section.style.opacity = "0.5"`;
  const two = `${TEXT}\n${TEXT}`;
  assert.match(await refusal(two, code), /^Slide 1 \(text\).*see-through.*; and so did 1 other slide\. That is/);
  const words = `${TEXT}\n# text: Two\n${"word ".repeat(400)}`;
  assert.match(await refusal(words, code), /^\["\d+ words too many/);
});
