"use strict";

// An .svg with grain in it, whose pixels no file holds in little: printed as it is, Chrome
// draws its filter anew on each page of the PDF, with 4 times the pixels a side. Ten slides on
// one grain made 554 MB and took 2.3 GB of memory. So it is with a photo or a gradient under a
// filter or in a pattern: five small photos in patterns made 140 MB, one card with a gradient
// and a shadow 28.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME, dir, withParams } = require("./helpers");
const { folder, svg, png } = require("./kits");
const { chrome: browser, close, drawPdf, jobOf, objectsOf, open, slidesDrawn } = require("./draw-helpers");
const { TOGETHER_MOST, findPictures, preparePictures } = require(path.join(LIB, "pictures"));

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const NOISE = '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3"/></filter>';
const BLUR = '<filter id="n"><feGaussianBlur stdDeviation="20"/></filter>';
const FADE = '<linearGradient id="g"><stop stop-color="#7b2ff7"/><stop offset="1" stop-color="#f107a3"/></linearGradient>';
const rect = (more = "") => `<rect width="1080" height="1350" ${more}/>`;
const box = 'viewBox="0 0 1080 1350"';
const paper = `${NOISE}${rect('fill="#f3efe6"')}${rect('filter="url(#n)" opacity=".3"')}`;
const grain = svg(paper, box);
const veil = svg(`${NOISE}<circle cx="540" cy="675" r="500" filter="url(#n)"/>`, box);
const PHOTO = `data:image/png;base64,${png(8, 10, [200, 90, 40, 255]).toString("base64")}`;
const photo = `<image width="1080" height="1350" href="${PHOTO}"`;

const TEXT = { pdf: "text", width: 1080, height: 1350 };
async function made(files, { fill = false, set = TEXT } = {}) {
  const names = Object.keys(files);
  const slides = names.map((name, at) => ({ number: at + 1, line: at + 1, kind: "picture", picture: { line: at + 1, name, alt: "", fill }, halves: [] }));
  const found = findPictures(slides, { places: { first: [folder(files)], last: null } });
  assert.deepEqual(found.faults, []);
  const got = await preparePictures(browser(), found, null, { set });
  assert.deepEqual(got.faults, []);
  return names.map((name) => got.pictures.get(name));
}
// What the .svg for the PDF holds: the first tag's sides, the kind and the sides of its pixels, and the red of
// those at the places asked for.
async function inside({ print }, places = null) {
  const text = print.bytes.toString();
  const [, says, mime, data] = /^<svg xmlns="[^"]+" ([^>]+)><image [^>]*href="data:([^;]+);base64,([^"]+)"\/><\/svg>$/.exec(text);
  const page = await browser().openPage("<!doctype html>", { width: 100, height: 100, files: { in: { bytes: Buffer.from(data, "base64"), mime } } });
  try {
    const { red, ...sides } = await page.evaluate(`(async () => {
      const bitmap = await createImageBitmap(await (await fetch("in")).blob());
      const { width, height } = bitmap;
      const context = new OffscreenCanvas(width, height).getContext("2d");
      context.drawImage(bitmap, 0, 0);
      return { width, height, red: ${JSON.stringify(places || [])}.map(([x, y]) => context.getImageData(x * (width - 1), y * (height - 1), 1, 1).data[0]) };
    })()`);
    return { says, mime, ...sides, ...(places && { red }) };
  } finally {
    await page.close();
  }
}

test("which .svg goes into the PDF as pixels: one that makes noise, and one with a photo or a gradient under a filter or in a pattern, written however, and no shadow of flat shapes beside them", chrome, async () => {
  const nested = (one) => svg(`<image width="1080" height="1350" href="data:image/svg+xml;base64,${Buffer.from(one).toString("base64")}"/>`, box);
  const cases = [
    [grain, true],
    [veil, true],
    [nested(grain), true],
    [svg(`${BLUR}${photo} filter="url(#n)"/>`, box), true],
    [svg(`${photo} style="filter:grayscale(1)"/>`, box), true],
    [svg(`<style>@media print{.a{filter:blur(4px)}}</style>${photo} class="a"/>`, box), true],
    [nested(svg(`${photo} style="filter:grayscale(1)"/>`, box)), true],
    [svg(`<style>.a{mask:url("data:image/svg+xml;base64,${Buffer.from(veil).toString("base64")}")}</style>${rect('fill="#c00" class="a"')}`, box), true],
    [svg(`<pattern id="p" width="1" height="1"><use href="#i"/></pattern>${photo} id="i"/>${rect('fill="url(#p)"')}`, box), true],
    [svg(`<pattern id="p" width="1" height="1">${photo}/></pattern>${rect('fill="url(#p)"')}`, box), true],
    [svg(`<pattern id="p" width="1" height="1"><circle r="9"/></pattern>${rect('fill="url(#p)"')}${photo}/>`, box), false],
    // A gradient as the programs people draw with write it: with attributes, in a style, by classes, with a use.
    [svg(`${BLUR}${FADE}<g filter="url(#n)">${rect('fill="url(#g)"')}</g>`, box), true],
    [svg(`${BLUR}${FADE}${rect('style="fill:url(#g);filter:url(#n)"')}`, box), true],
    [svg(`<style>.a{fill:url(#g)}.b{filter:url(#n)}</style>${BLUR}${FADE}<g class="b">${rect('class="a"')}</g>`, box), true],
    [svg(`<style>@namespace s "http://www.w3.org/2000/svg"; s|rect{filter:url(#n)}</style>${BLUR}${FADE}${rect('fill="url(#g)"')}`, box), true],
    [svg(`${BLUR}${FADE}<defs>${rect('id="r" fill="url(#g)"')}</defs><use href="#r" filter="url(#n)"/>`, box), true],
    [svg(`${FADE}<pattern id="p" width="1" height="1">${rect('fill="url(#g)"')}</pattern>${rect('fill="url(#p)"')}`, box), true],
    [svg(`${BLUR}${FADE.replace(/linear/g, "radial")}${rect('fill="url(#g)" filter="url(#n)"')}`, box), true],
    [svg(`<filter id="n"><feImage href="${PHOTO}"/></filter>${rect('fill="#c00" filter="url(#n)"')}`, box), true],
    // What lies beside it is drawn as it is, and so are flat shapes under it.
    [svg(`${BLUR}${FADE}${rect('fill="url(#g)"')}${rect('fill="#c00" filter="url(#n)"')}`, box), false],
    [svg(`${BLUR}${photo}/>${rect('fill="#c00" filter="url(#n)"')}`, box), false],
    [svg(`${BLUR}${rect('fill="#c00" filter="url(#n)"')}`, box), false],
    [svg(`<style>.a{filter:none}</style>${BLUR}${photo} class="a" filter="none" style="filter:none"/>`, box), false],
    [svg(`${photo}/>${FADE}${rect('fill="url(#g)"')}`, box), false],
    [svg(rect('fill="#c00"'), box), false],
  ];
  const all = await made(Object.fromEntries(cases.map(([text], at) => [`c${at}.svg`, text])));
  assert.deepEqual(all.map((one) => one.grain), cases.map(([, is]) => is));
  assert.deepEqual(all.map((one) => Boolean(one.print)), cases.map(([, is]) => is));
  // The file itself goes on as it is, into source/ and onto the slides.
  all.forEach((one, at) => assert.equal(one.bytes.toString(), cases[at][0]));
});

test("a drawing with a class and a gradient of its own for each of its 4,900 shapes, as programs write them, is drawn in time", chrome, async () => {
  const each = (write) => Array.from({ length: 4900 }, (none, at) => write(at)).join("");
  const fades = each((at) => `<linearGradient id="g${at}"><stop stop-color="#c00"/><stop offset="1"/></linearGradient>`);
  const shapes = each((at) => `<path class="c${at}" d="M${at % 1000} ${at % 1300}h60v60z"/>`);
  const [one] = await made({ "a.svg": svg(`<style>${each((at) => `.c${at}{fill:url(#g${at})}`)}</style>${fades}${shapes}`, box) });
  assert.equal(one.grain, false);
});

test("for the PDF it has twice the pixels of its slide: as JPEG, or as PNG where the ground is seen through it, so large that it fills the slide where that was asked", chrome, async () => {
  const [plain, clear] = await made({ "a.svg": grain, "b.svg": veil });
  assert.deepEqual(await inside(plain), { says: 'viewBox="0 0 1080 1350"', mime: "image/jpeg", width: 2160, height: 2700 });
  assert.deepEqual(await inside(clear), { says: 'viewBox="0 0 1080 1350"', mime: "image/png", width: 2160, height: 2700 });
  // Where the sides are no whole numbers its outermost pixels are soft: that is no PNG, and no dark line either.
  const [odd] = await made({ "a.svg": svg(`${NOISE}${rect('fill="#f3efe6"')}`, 'viewBox="0 0 24.5 30.7" width="24.5" height="30.7"') });
  const { mime, red } = await inside(odd, [[0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1]]);
  assert.equal(mime, "image/jpeg");
  assert.ok(red.every((value) => Math.abs(value - 0xf3) < 2), String(red));
  // What they get lies under the picture and never over it, so that its edges stay where they are.
  const [barred] = await made({ "a.svg": svg(`${NOISE}${rect('fill="#fff"')}<rect x="20" width="40" height="1350"/>`, box) });
  const edge = await inside(barred, [[39 / 2159, 0.5], [40 / 2159, 0.5]]);
  assert.deepEqual(edge.red.map((value) => value > 127), [true, false], String(edge.red));
  const wide = svg(paper, 'viewBox="0 0 900 600"');
  const sides = async (options) => (({ width, height }) => [width, height])(await inside((await made({ "a.svg": wide }, options))[0]));
  assert.deepEqual(await sides(), [2160, 1440]);
  assert.deepEqual(await sides({ fill: true }), [3840, 2560], "no side has more than 3,840, as with a photo");
  assert.deepEqual(await sides({ set: { ...TEXT, width: 1080, height: 1920 } }), [2160, 1440]);
  const [loose] = await made({ "a.svg": svg(paper, `${box} preserveAspectRatio="none"`) });
  assert.deepEqual(await inside(loose), { says: `${box} preserveAspectRatio="none"`, mime: "image/jpeg", width: 2160, height: 2700 });
});

test('one the ground is seen through is never cut on a slide, so "fill" makes it no larger for the PDF', chrome, async () => {
  const round = svg(`${NOISE}<circle cx="300" cy="300" r="290" filter="url(#n)"/>`, 'viewBox="0 0 600 600"');
  const [one] = await made({ "a.svg": round }, { fill: true, set: { ...TEXT, height: 1920 } });
  assert.deepEqual(await inside(one), { says: 'viewBox="0 0 600 600"', mime: "image/png", width: 2160, height: 2160 });
});

test("it is the file it stands for once more, as large and with all in its place, whatever that says of its size", chrome, async () => {
  // Its noise is on nothing here, as what is to be seen is the place of its shapes.
  const signs = (paper) => `${NOISE}${rect(paper)}<rect x="90" y="120" width="320" height="200" fill="#c00"/><circle cx="820" cy="1120" r="150" fill="#00c"/>`;
  const files = Object.fromEntries(
    [
      box, `${box} width="200" height="250"`, `${box} width="30mm" height="1cm"`, `viewBox="-5 0,600 200" width="100%" height="100%"`, 'width="300" height="200"', `${box} width="400"`,
      `${box} width="10em" height="10em"`, `${box} width="calc(5em + 100px)" height="200"`, `${box} width="300 px" height="300"`, `${box} preserveAspectRatio="none"`,
    ].map((says, at) => [
      `s${at}.svg`, svg(signs('fill="#f3efe6"'), says),
    ]),
  );
  files["veil.svg"] = svg(signs('fill="#f3efe6" opacity=".5"'), box);
  for (const one of await made(files)) {
    const page = await browser().openPage("<!doctype html>", { width: 100, height: 100, files: { a: one, b: one.print } });
    try {
      const [file, print] = await page.evaluate(`Promise.all(["a", "b"].map(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const context = new OffscreenCanvas(120, 150).getContext("2d");
        context.drawImage(image, 0, 0, 120, 150);
        return { sides: [image.naturalWidth, image.naturalHeight], data: [...context.getImageData(0, 0, 120, 150).data] };
      }))`);
      assert.deepEqual(print.sides, file.sides, one.named);
      const apart = file.data.reduce((sum, value, at) => sum + Math.abs(value - print.data[at]), 0) / file.data.length;
      assert.ok(apart < 1, `${one.named}: ${apart}`);
    } finally {
      await page.close();
    }
  }
});

test("no other PDF needs it, and what it holds counts with the pictures of the carousel", chrome, async () => {
  for (const pdf of ["pictures", "none"]) {
    const [one] = await made({ "a.svg": grain }, { set: { ...TEXT, pdf } });
    // Never the bytes themselves: node writes each of them out where two are not the same, and 20,000 took 3 GB.
    assert.deepEqual([one.grain, one.print === null], [true, true], pdf);
  }
  const [one] = await made({ "a.svg": veil });
  const many = Math.ceil(TOGETHER_MOST / (one.print.bytes.length + one.bytes.length));
  assert.ok(many < 40, `${many}`);
  // A page that gives that one again and again, as many as take them past the bound.
  const again = { judge: { width: 1080, height: 1350, parts: 4, grain: true }, look: { width: 512, height: 640 }, flattened: { says: box, mime: "image/png", data: "A".repeat(4 * Math.ceil(one.print.bytes.length / 4)) } };
  const standIn = { openPage: async () => ({ evaluate: async (code) => again[/^\w+/.exec(code)[0]], close: async () => {} }) };
  const files = Object.fromEntries(Array.from({ length: 40 }, (_, at) => [`${at}.svg`, `${veil}<!--${at}-->`]));
  const slides = Object.keys(files).map((name, at) => ({ number: at + 1, line: at + 1, kind: "picture", picture: { line: at + 1, name, alt: "", fill: false }, halves: [] }));
  const got = await preparePictures(standIn, findPictures(slides, { places: { first: [folder(files)], last: null } }), null, { set: TEXT });
  assert.equal(got.faults.length, 1);
  assert.match(got.faults[0].words, /^the pictures are too large together: made ready for the slides, the first \d+ of 40 hold .* MiB, as it goes into the PDF as pixels; pdf as "pictures" needs none of them\. Give /);
});

test("the grain of all slides is in the PDF once, as pixels, and a PDF of pictures has such a slide as JPEG", chrome, async () => {
  const outline = ["Look first", "Then cut", "Then fold"].map((words) => `# picture: ${words}\n![grain](a.svg "fill")`).join("\n\n");
  const images = (pdf) => [...objectsOf(pdf).values()].map(({ body }) => body).filter((body) => /\/Subtype \/Image/.test(body) && /\/Width (?:2160|4500)/.test(body));
  for (const [kind, count] of [["text", 1], ["pictures", 3]]) {
    const [one] = await made({ "a.svg": grain }, { fill: true, set: { ...TEXT, pdf: kind } });
    const job = jobOf(outline, { pictures: [["a.svg", one]], pdf: kind });
    const drawn = await slidesDrawn(job);
    assert.deepEqual(drawn.faults, []);
    const { bytes } = await drawPdf(browser(), job, drawn);
    assert.ok(bytes < 12e6, `${kind}: ${bytes}`);
    const found = images(job.run.made.get("carousel.pdf"));
    assert.deepEqual([found.length, found.every((body) => /DCTDecode/.test(body))], [count, true], kind);
  }
});

test("a whole run has the pixels in its PDF alone: its slides and source/ have the file itself", chrome, () => {
  const out = path.join(dir, "whole");
  const outline = '# Look first\n\n# picture: Then cut\n![grain](a.svg "fill")';
  const made = withParams({ outline, pictures: folder({ "a.svg": grain }), out, lang: "en", json: true });
  assert.equal(made.status, 0, made.stderr);
  const images = [...objectsOf(fs.readFileSync(path.join(out, "carousel.pdf"))).values()].filter(({ body }) => /\/Subtype \/Image/.test(body));
  assert.deepEqual(images.map(({ body }) => [/\/Width (\d+)/.exec(body)[1], /DCTDecode/.test(body)]), [["2160", true]]);
  assert.equal(fs.readFileSync(path.join(out, "source", "pictures", "a.svg"), "utf8"), grain);
  assert.doesNotMatch(fs.readFileSync(path.join(out, "carousel.json"), "utf8"), /"(?:grain|print)"/);
});

test("a PDF that grows past 256 MiB all the same is not read to its end, and what helps is named", chrome, async () => {
  const helps = {
    text: /^Error: The PDF comes to more than 256 MiB, as a drawing in it takes that much; give pdf as "pictures", which makes/,
    pictures: /^Error: The PDF comes to more than 256 MiB, as pictures in it that are no JPEG take that much; give them as JPEG, or fewer slides$/,
  };
  for (const [pdf, words] of Object.entries(helps)) {
    const job = jobOf("# One\n\n# Two", { pdf });
    const drawn = await slidesDrawn(job);
    let pieces = 0;
    const large = {
      openPage: async (...more) => ({
        ...(await browser().openPage(...more)),
        stream: async (handle, each) => {
          for (; pieces < 400; pieces++) await each(Buffer.alloc(1 << 20));
        },
      }),
    };
    await assert.rejects(drawPdf(large, job, drawn), words);
    assert.equal(pieces, 256);
    assert.ok(!job.run.made.has("carousel.pdf"));
  }
});
