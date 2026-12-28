"use strict";

// What runs in the page a picture is prepared in (pictures.js): functions of the
// browser, handed over as text, that see no variable of this file and no module of the
// kit. Each picture is the file "in" beside the page.

// ─── a picture of pixels ──────────────────────────────────────────────────

// The file as something a canvas draws, or null where Chrome cannot decode it whole.
// createImageBitmap refuses a picture that is cut off, which an <img> draws half of; of
// an .svg it takes none, so that one is an <img>.
async function opened(blob) {
  try {
    if (!blob.type.startsWith("image/svg")) return await createImageBitmap(blob);
    const image = new Image();
    image.src = "in";
    await image.decode();
    return image.naturalWidth && image.naturalHeight ? image : null;
  } catch {
    return null;
  }
}

async function given() {
  return (await fetch("in")).blob();
}

function drawn(source, width, height) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return { canvas, context };
}

// Draws a photo or a screenshot anew within the sides it may have, turned as its EXIF
// says and in sRGB, so that its pixels go on and nothing else of its file does.
// { data, type, width, height, own, edge, flat, sides, clear }, or { refused: true }.
async function prepare({ wide, high }) {
  const bitmap = await opened(await given());
  if (!bitmap) return { refused: true };
  const own = { width: bitmap.width, height: bitmap.height };
  const share = Math.min(1, wide / own.width, high / own.height);
  const [width, height] = [own.width, own.height].map((side) => Math.max(1, Math.round(side * share)));
  const { canvas, context } = drawn(bitmap, width, height);
  bitmap.close();
  const png = await canvas.convertToBlob({ type: "image/png" });
  // A screenshot is the smaller of the two as PNG, or nearly, and keeps its letters
  // sharp; a photo is many times larger. JPEG has nothing see-through.
  const jpeg = seeThrough(context.getImageData(0, 0, width, height).data)
    ? null
    : await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
  const best = jpeg && png.size > jpeg.size * 3 ? jpeg : png;
  // Told of the file that goes on and not of what it was made from, so that a change of
  // the carousel, which has that file alone, is told the same.
  const looked = await seen(await createImageBitmap(best), width, height);
  return { data: await base64(best), type: best === png ? "png" : "jpeg", own, ...looked };
}

// What prepare() tells of a picture, for one that is not drawn anew: a picture of the
// earlier carousel, or an .svg, which is laid on the canvas as large as the sides given,
// as it has no pixels of its own.
async function look(sides) {
  const source = await opened(await given());
  if (!source) return { refused: true };
  return seen(source, ...(sides ? [sides.width, sides.height] : [source.width, source.height]));
}
async function seen(source, width, height) {
  const { canvas, context } = drawn(source, width, height);
  return { width, height, clear: seeThrough(context.getImageData(0, 0, width, height).data), ...edgeOf(canvas) };
}

// An .svg with grain in it as the same box with its pixels in it, for the PDF, so large that it
// fills the sides given, or for a picture that is not cut, fits in them. Its first tag keeps what
// says how large it is, or its slide would come out otherwise.
async function flattened({ wide, high, fill, most }) {
  const blob = await given();
  const source = await opened(blob);
  if (!source) return { refused: true };
  const root = new DOMParser().parseFromString(await blob.text(), "image/svg+xml").documentElement;
  // With both sides said the pixels fill them, else the box says how the one hangs on the other, or that it does
  // not. Chrome reads a side with no length in it as 100%, and a share says none.
  const read = ["width", "height"].map((side) => [side, root[side].baseVal.valueAsString]);
  const says = read.filter(([, length]) => /^[\w.+*/(), -]+$/.test(length)).map(([side, length]) => `${side}="${length}"`);
  const loose = says.length < 2 && root.preserveAspectRatio.baseVal.align === SVGPreserveAspectRatio.SVG_PRESERVEASPECTRATIO_NONE;
  if (says.length < 2) says.push(`viewBox="0 0 ${root.viewBox.baseVal.width} ${root.viewBox.baseVal.height}"`);
  if (loose) says.push('preserveAspectRatio="none"');
  const [w, h] = loose ? [wide, high] : [source.naturalWidth, source.naturalHeight];
  const share = Math.min((fill ? Math.max : Math.min)(wide / w, high / h), most / Math.max(w, h));
  const [width, height] = [w, h].map((side) => Math.max(1, Math.round(side * share)));
  const { canvas, context } = drawn(source, width, height);
  // Where a side is no whole number the outermost pixels are soft, and no ground is meant to be seen there: they
  // get what lies beside them, as JPEG would have a dark line there.
  const clear = seeThrough(context.getImageData(1, 1, width - 2, height - 2).data);
  context.globalCompositeOperation = "destination-over";
  if (!clear) context.drawImage(canvas, -2, -2, width + 4, height + 4);
  const flat = await canvas.convertToBlob(clear ? { type: "image/png" } : { type: "image/jpeg", quality: 0.9 });
  return { says: says.join(" "), mime: flat.type, data: await base64(flat) };
}

// Whether some of it lets the ground through. An edge drawn soft by a hair is not that.
function seeThrough(data) {
  for (let at = 3; at < data.length; at += 4) if (data[at] < 250) return true;
  return false;
}

// The mean color of the outermost 64th of a picture, and whether 0.85 of that edge has
// it: such a picture can go on into its slide. Where the edge is see-through its color
// is that of the rest of it, or white, and it is not flat.
function edgeOf(canvas) {
  const { context } = drawn(canvas, 64, 64);
  const { data } = context.getImageData(0, 0, 64, 64);
  const all = [];
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const at = (y * 64 + x) * 4;
      if (x < 1 || y < 1 || x > 62 || y > 62) all.push([...data.slice(at, at + 4)]);
    }
  }
  const inked = all.filter((pixel) => pixel[3] > 127);
  const mean = [0, 1, 2].map((k) => (inked.length ? inked.reduce((sum, pixel) => sum + pixel[k], 0) / inked.length : 255));
  const near = inked.filter((pixel) => mean.every((value, k) => Math.abs(pixel[k] - value) < 12));
  return { edge: hexOf(mean), flat: near.length / all.length > 0.85, solid: solidOf(data), sides: sidesSeen(data) };
}

// How much of the box around what is solid is solid: little of a drawing in lines, most of a window
// with round corners, whatever empty edge or shadow is around it. 0 where all of it has one color, as
// a sign filled with it is nothing but its shape.
function solidOf(data) {
  const inside = Array.from({ length: 64 * 64 }, (_, at) => at).filter((at) => data[at * 4 + 3] > 200);
  if (inside.length === 64 * 64) return 1;
  const middle = [0, 1, 2].map((k) => inside.reduce((sum, at) => sum + data[at * 4 + k], 0) / inside.length);
  if (inside.filter((at) => middle.every((value, k) => Math.abs(data[at * 4 + k] - value) < 12)).length > 0.97 * inside.length) return 0;
  const [across, down] = [inside.map((at) => at % 64), inside.map((at) => at >> 6)];
  const long = (some) => Math.max(...some) - Math.min(...some) + 1;
  return inside.length ? inside.length / (long(across) * long(down)) : 0;
}

// The mean color of each side of a picture seen as 64 by 64: of its outermost row, or,
// where that is see-through, of the first solid point met from that side, as that is
// what a field beside it has to stand apart from. White for one that shows nothing.
function sidesSeen(data) {
  const met = (place) => {
    const points = [];
    for (let along = 0; along < 64; along++) {
      for (let deep = 0; deep < 64; deep++) {
        const [x, y] = place(along, deep);
        const at = (y * 64 + x) * 4;
        if (data[at + 3] <= 200) continue;
        points.push([...data.slice(at, at + 3)]);
        break;
      }
    }
    return hexOf([0, 1, 2].map((k) => (points.length ? points.reduce((sum, point) => sum + point[k], 0) / points.length : 255)));
  };
  return { top: met((a, b) => [a, b]), right: met((a, b) => [63 - b, a]), bottom: met((a, b) => [a, 63 - b]), left: met((a, b) => [b, a]) };
}

function hexOf(color) {
  return `#${color.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

// A blob as base64, in pieces, as one call takes no more than some 65,000 arguments.
async function base64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768));
  return btoa(text);
}

// ─── a logo ───────────────────────────────────────────────────────────────

// A logo's parts as they are seen at a height of 160, or at a width of 1,600 where it
// is longer than ten times its height: `one`, whether all of it is one color, and of
// each part that hangs together and has at least 0.005 of the ink up to 40 of the
// luminances in it, from the darkest to the lightest; `bare`, whether it is a sign alone.
// `letters`: how many the brand's name has.
async function parts({ width, height, letters }) {
  const source = await opened(await given());
  if (!source) return { refused: true };
  const bare = isSign(source, { width, height, letters });
  const share = Math.min(160 / height, 1600 / width);
  const [w, h] = [width, height].map((side) => Math.max(1, Math.round(side * share)));
  const { context } = drawn(source, w, h);
  const { data } = context.getImageData(0, 0, w, h);
  const linear = Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const inked = (k) => data[k * 4 + 3] > 127;
  const done = new Uint8Array(w * h);
  const found = [];
  let ink = 0;
  let one = true;
  let first = null;
  for (let start = 0; start < w * h; start++) {
    if (done[start] || !inked(start)) continue;
    const stack = [start];
    const values = [];
    done[start] = 1;
    while (stack.length) {
      const k = stack.pop();
      const [r, g, b, a] = data.subarray(k * 4, k * 4 + 4);
      // A soft edge has a color of its own, so only full ink tells how many there are.
      if (a > 250) {
        first = first || [r, g, b];
        if ([r, g, b].some((value, q) => Math.abs(value - first[q]) > 24)) one = false;
      }
      values.push(Number((0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b]).toFixed(4)));
      const x = k % w;
      for (const next of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
        if (next < 0 || next >= w * h || done[next] || !inked(next)) continue;
        done[next] = 1;
        stack.push(next);
      }
    }
    ink += values.length;
    found.push(values);
  }
  const large = found.filter((values) => values.length >= ink * 0.005);
  return {
    one,
    bare,
    parts: large.map((values) => {
      values.sort((a, b) => a - b);
      const count = Math.min(40, values.length);
      return Array.from({ length: count }, (_, at) => values[Math.floor((at * values.length) / count)]);
    }),
  };
}

// Whether a logo is a sign alone, which has no name in it: what is seen of it is at most 1.5 times
// as wide as it is high, and it does not look as if it held words, as a name in two lines does, or
// one round a badge.
function isSign(source, { width, height, letters }) {
  const share = 480 / Math.max(width, height);
  const [w, h] = [width, height].map((side) => Math.max(1, Math.round(side * share)));
  const { data } = drawn(source, w, h).context.getImageData(0, 0, w, h);
  const ink = emptyBox();
  for (let k = 0; k < w * h; k++) if (data[k * 4 + 3] > 24) takeIn(ink, k % w, Math.floor(k / w));
  return ink.wide > 0 && ink.wide <= 1.5 * ink.high && !holdsWords(shapesOf(data, w, h), ink, letters);
}

// Letters are shapes of one color, each much smaller than the whole. The parts of a sign are few, or
// repeat, as its dots and bars do. So words are at least five shapes of which none is like another, or
// as many as the brand's name has letters, of three kinds, as in "Otto", or of two for a name of two
// letters. Letters written in one stroke are not told so, nor are three of nearly one size.
function holdsWords(shapes, ink, letters) {
  const alike = (one, other) => Math.abs(one - other) <= 0.08 * Math.max(one, other);
  const isSmall = ({ box, count }) => box.wide <= 0.5 * ink.wide && box.high <= 0.5 * ink.high && count >= 0.0004 * ink.wide * ink.high;
  const small = shapes.filter(isSmall);
  return small.some(({ color }) => {
    const kinds = [];
    const all = small.filter((one) => one.color.every((value, q) => Math.abs(value - color[q]) <= 48));
    for (const { box, count } of all) {
      const isKnown = kinds.some((kind) => alike(kind.box.wide, box.wide) && alike(kind.box.high, box.high) && alike(kind.count, count));
      if (!isKnown) kinds.push({ box, count });
    }
    return kinds.length >= 5 || (all.length >= letters && kinds.length >= Math.min(3, letters));
  });
}

// The separate shapes of a picture, { color, box, count: its pixels }: each hangs together and
// changes its color nowhere at once. A hole is a shape too, of a color no ink has, as letters can
// be cut out of a badge, but what lies around the picture is none.
function shapesOf(data, w, h) {
  const colorAt = (k) => (data[k * 4 + 3] > 127 ? data.subarray(k * 4, k * 4 + 3) : [-999, -999, -999]);
  const done = new Uint8Array(w * h);
  const shapes = [];
  for (let start = 0; start < w * h; start++) {
    if (done[start]) continue;
    const box = emptyBox();
    const sums = [0, 0, 0];
    const stack = [start];
    let count = 0;
    done[start] = 1;
    while (stack.length) {
      const k = stack.pop();
      const color = colorAt(k);
      const x = k % w;
      takeIn(box, x, Math.floor(k / w));
      for (const q of [0, 1, 2]) sums[q] += color[q];
      count++;
      for (const next of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
        if (next < 0 || next >= w * h || done[next]) continue;
        const other = colorAt(next);
        if ([0, 1, 2].some((q) => Math.abs(other[q] - color[q]) > 16)) continue;
        done[next] = 1;
        stack.push(next);
      }
    }
    const isAround = sums[0] < 0 && (!box.left || !box.top || box.left + box.wide === w || box.top + box.high === h);
    if (!isAround) shapes.push({ color: sums.map((sum) => sum / count), box, count });
  }
  return shapes;
}

const emptyBox = () => ({ left: 0, top: 0, wide: 0, high: 0 });
function takeIn(box, x, y) {
  const isFirst = !box.wide;
  const [right, bottom] = [isFirst ? x : Math.max(box.left + box.wide - 1, x), isFirst ? y : Math.max(box.top + box.high - 1, y)];
  box.left = isFirst ? x : Math.min(box.left, x);
  box.top = isFirst ? y : Math.min(box.top, y);
  box.wide = right - box.left + 1;
  box.high = bottom - box.top + 1;
}

// ─── an .svg ──────────────────────────────────────────────────────────────

// Reads an .svg and draws nothing: { width, height, parts, grain, inside }, how many elements
// are drawn of it, those of an .svg in it too, whether a PDF would have much of it as pixels that
// cannot be packed, and the pictures of pixels it holds as base64, or { why }, what in it no
// slide can have, as the end of the sentence "mark.svg ...".
// `most` elements at most once its `use` are followed.
async function judge({ most }) {
  return judged(await (await given()).text(), most, 0);
}

function judged(text, most, depth) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = doc.documentElement;
  if (doc.getElementsByTagName("parsererror").length || root.localName !== "svg") {
    return { why: "is no valid XML; save it anew from the program it was drawn with" };
  }
  if (!(root instanceof SVGSVGElement)) {
    return { why: 'does not say that it is an SVG; its first tag needs xmlns="http://www.w3.org/2000/svg"' };
  }
  const all = [root, ...root.querySelectorAll("*")];
  const inside = [];
  // How many parts an element draws beside itself, of an .svg in it or in its style.
  const nested = new Map();
  let grain = all.some((element) => element.localName === "feTurbulence");
  const outside = { why: "names a file outside itself, which no slide loads; put it into the .svg, or export it as PNG" };
  const moves = { why: "moves, and a slide stands still; give it without its animation, or as PNG" };

  // Its style sheets, and what CSS says in them and in a style attribute.
  const sheets = [];
  for (const element of all) if (element.localName === "style") sheets.push(plainCss(element.textContent));
  for (const node of doc.childNodes) if (node.nodeType === 7 && node.target === "xml-stylesheet") return outside;
  if (sheets.some((css) => /@import/i.test(css))) return outside;
  const rules = sheets.flatMap((css) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    return rulesOf(sheet.cssRules);
  });
  if (rules.some((rule) => rule instanceof CSSKeyframesRule || (rule.style && names(rule.style.animationName)))) return moves;

  for (const element of all) {
    const name = element.localName;
    if (name === "foreignObject") {
      return { why: "holds a part of a web page (foreignObject), which a picture cannot be sure to show; export it as PNG" };
    }
    const moving = /^(?:animate|animateColor|animateMotion|animateTransform|set)$/.test(name);
    if (moving || (element.style && names(element.style.animationName))) return moves;
    for (const { localName, name: written, value } of element.attributes) {
      const texts = localName === "href" || localName === "src"
        ? (name === "a" ? [] : [value.trim()])
        : addresses(localName === "style" ? plainCss(value) : value);
      for (const address of texts) {
        const held = holds(address, name === "use" ? "nothing" : "image");
        if (!held) return outside;
        // Of an href and an xlink:href Chrome draws the first alone, and some programs write both.
        const second = localName === "href" && written !== "href" && element.hasAttribute("href");
        if (held.parts && !second) nested.set(element, (nested.get(element) || 0) + held.parts);
        if (held.grain && !second) grain = true;
        if (held.why || held.base64) inside.push(held);
      }
    }
  }
  const styled = new Map();
  for (const css of sheets) {
    for (const address of addresses(css)) {
      const held = holds(address, "font");
      if (!held) return outside;
      if (held.parts) styled.set(address, held.parts);
      if (held.grain) grain = true;
      if (held.why || held.base64) inside.push(held);
    }
  }
  const wrong = inside.find((one) => one.why);
  if (wrong) return wrong;

  const bound = String(most).replace(/\B(?=(\d{3})+$)/g, ",");
  const drawn = all.length > most ? all.length : drawnElements(doc, root);
  if (drawn > most) {
    return { why: `comes to more than ${bound} parts once all its copies (use) are drawn; export it as PNG` };
  }
  if (withoutFont(all, rules)) {
    return { why: "has words in it without their font, and a picture cannot have the fonts of the slides; turn its words into outlines" };
  }

  const box = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const boxed = box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
  const sides = ["width", "height"].map((side) => pixels(root.getAttribute(side)));
  if (sides.some((side) => side === 0)) return { why: "has a width or a height of 0; give its first tag those it is drawn at" };
  if (!boxed && !sides.every(Boolean)) return { why: "says no size; give its first tag a viewBox, or a width and a height" };
  const [width, height] = boxed ? [box[2], box[3]] : sides;
  if (Math.max(width / height, height / width) > 20) {
    return { why: "is more than 20 times as long on one side as on the other; cut it to what it shows" };
  }
  if (styled.size) for (const rule of rules) {
    if (!(rule instanceof CSSStyleRule)) continue;
    const texts = [...rule.style.cssText.matchAll(/url\("((?:[^"\\]|\\[^])*)"\)/g)].map(([, text]) => plainCss(text).trim());
    const held = texts.reduce((sum, text) => sum + (styled.get(text) || 0), 0);
    if (held) for (const element of all) if (element.matches(rule.selectorText)) nested.set(element, (nested.get(element) || 0) + held);
  }
  const parts = nested.size ? drawnElements(doc, root, nested) : drawn;
  return { width, height, parts, grain: grain || manyPixels(), inside: inside.map((one) => one.base64) };

  // Whether a photo or a gradient is under a filter or in a pattern, drawn there or named there: Chrome prints
  // that as pixels, which take as much as grain does. Those of flat shapes under one, as of a shadow or a glow,
  // are smooth and take next to nothing.
  function manyPixels() {
    // Each rule is asked once for its elements, as programs write one for each shape of thousands.
    const styles = new Map(all.map((element) => [element, element.style ? [element.style] : []]));
    for (const { selectorText, style } of rules.filter((rule) => rule instanceof CSSStyleRule && /url\(|filter/.test(rule.style.cssText))) {
      // A selector with a prefix or within another cannot be asked, and counts for every element.
      for (const element of /[|&]/.test(selectorText) ? all : doc.querySelectorAll(selectorText)) styles.get(element).push(style);
    }
    const filtered = (element) => names(element.getAttribute("filter")) || styles.get(element).some((style) => names(style.filter));
    const within = new Set(all.filter((element) => element.localName === "pattern" || filtered(element)));
    for (const element of within) {
      if (/^(?:image|feImage|linearGradient|radialGradient)$/.test(element.localName)) return true;
      const said = [...[...element.attributes].map(({ value }) => value), ...styles.get(element).map(({ cssText }) => cssText)];
      const named = said.flatMap((text) => [text, ...addresses(text)]).filter((text) => text.startsWith("#")).map((text) => doc.getElementById(text.slice(1)));
      for (const next of [...element.children, ...named]) if (next) within.add(next);
    }
    return false;
  }

  // Whether a name of an animation, or a filter, is one: none is no name.
  function names(value) {
    return Boolean(value) && !/^(?:none|initial|unset|revert|inherit)$/.test(value);
  }

  // What an address in an .svg stands for: nothing to load for a part of the file
  // itself, a picture or a font written into it, or null for anything outside.
  function holds(address, what) {
    if (!address || address.startsWith("#")) return {};
    const data = /^data:([^,;]*)([^,]*),([^]*)$/i.exec(address);
    if (!data || what === "nothing") return null;
    const type = data[1].trim().toLowerCase();
    const font = /^(?:font\/|application\/(?:x-)?font|application\/vnd\.ms-(?:fontobject|opentype)|application\/octet-stream$)/;
    if (font.test(type)) return what === "font" ? {} : null;
    if (!type.startsWith("image/")) return null;
    let content;
    try {
      content = /;\s*base64/i.test(data[2]) ? atob(decodeURIComponent(data[3]).replace(/\s+/g, "")) : unescape(data[3]);
    } catch {
      return { why: "holds a picture that cannot be read; save it anew from the program it was drawn with" };
    }
    if (type !== "image/svg+xml") return { base64: btoa(content) };
    // An .svg in an .svg passes the same questions.
    if (depth > 2) return { why: "holds an .svg in an .svg in an .svg; export it as PNG" };
    const got = judged(new TextDecoder().decode(Uint8Array.from(content, (c) => c.charCodeAt(0))), most, depth + 1);
    if (got.why) return { why: `holds an .svg that ${got.why}` };
    inside.push(...got.inside.map((each) => ({ base64: each })));
    return { parts: got.parts, grain: got.grain };
  }
}

// CSS without its comments and with its escapes solved, so that a word in it is found
// however it is written.
function plainCss(css) {
  const signOf = (all, hex, letter) => (hex ? String.fromCodePoint(Math.min(parseInt(hex, 16) || 0xfffd, 0x10ffff)) : letter);
  return css.replace(/\/\*[^]*?(?:\*\/|$)/g, " ").replace(/\\([0-9a-f]{1,6})\s?|\\([^])/gi, signOf);
}

// Each url() of a value, without its quotes.
function addresses(value) {
  if (!/url\(/i.test(value)) return [];
  const all = value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))/gi);
  return [...all].map(([, double, single, plain]) => (double ?? single ?? plain).trim());
}

// The rules of a style sheet, those inside @media and @supports too.
function rulesOf(list) {
  const rules = [];
  const open = [...list];
  while (open.length) {
    const rule = open.pop();
    rules.push(rule);
    if (rule.cssRules && !(rule instanceof CSSKeyframesRule)) open.push(...rule.cssRules);
  }
  return rules;
}

// A length as pixels, 0 for none at all, or null for one that hangs on what is around
// it, as a share does.
function pixels(value) {
  const length = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(px|pt|pc|mm|cm|in|)\s*$/i.exec(value || "");
  if (!length) return null;
  const unit = { px: 1, "": 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 }[length[2].toLowerCase()];
  return Math.max(0, Number(length[1]) * unit);
}

// How many elements are drawn once every `use` stands for what it names: 1,074 bytes
// of them, each naming ten of the next, took 1.1 GB. Counted from the leaves up, each
// element once; one that names what it stands in is not followed, as Chrome does not.
// `nested` has what an element holds beside itself, as an .svg in it.
function drawnElements(doc, root, nested = new Map()) {
  const total = new Map();
  const stack = [[root, false]];
  const open = new Set();
  const partsOf = (element) => {
    const parts = [...element.children];
    const address = () => element.getAttribute("href") || element.getAttributeNS("http://www.w3.org/1999/xlink", "href") || "";
    const href = element.localName === "use" ? address() : "";
    const named = href.trim().startsWith("#") ? doc.getElementById(href.trim().slice(1)) : null;
    return named ? [...parts, named] : parts;
  };
  while (stack.length) {
    const [element, left] = stack.pop();
    if (left) {
      open.delete(element);
      total.set(element, partsOf(element).reduce((sum, part) => sum + (total.get(part) || 0), 1 + (nested.get(element) || 0)));
    } else if (!total.has(element) && !open.has(element)) {
      open.add(element);
      stack.push([element, true]);
      for (const part of partsOf(element)) if (!total.has(part) && !open.has(part)) stack.push([part, false]);
    }
  }
  return total.get(root);
}

// Whether words in it would be drawn in some other font: each needs a family that an
// @font-face of the .svg itself has a file for.
function withoutFont(all, rules) {
  const first = (list) => ((list || "").split(",")[0] || "").trim().replace(/^["']|["']$/g, "").toLowerCase();
  const inside = (rule) => addresses(rule.style.getPropertyValue("src")).some((address) => /^data:/i.test(address));
  const faces = rules.filter((rule) => rule instanceof CSSFontFaceRule && inside(rule));
  const held = new Set(faces.map((rule) => first(rule.style.getPropertyValue("font-family"))));
  const styled = rules.filter((rule) => rule instanceof CSSStyleRule && rule.style.fontFamily);
  const written = (node) => (node.nodeType === 3 || node.nodeType === 4) && node.data.trim();
  const words = all.filter((element) => element.closest("text") && [...element.childNodes].some(written));
  if (!words.length) return false;
  if (!held.size) return true;
  const familyOf = (element) => {
    for (let at = element; at && at.nodeType === 1; at = at.parentNode) {
      if (at.style && at.style.fontFamily) return first(at.style.fontFamily);
      const rule = styled.find(({ selectorText }) => at.matches(selectorText));
      if (rule) return first(rule.style.fontFamily);
      if (at.hasAttribute("font-family")) return first(at.getAttribute("font-family"));
    }
    return "";
  };
  return words.some((element) => !held.has(familyOf(element)));
}

// The page itself, with all of them in it.
const FUNCTIONS = [
  given, opened, drawn, prepare, look, seen, flattened, seeThrough, edgeOf, solidOf, sidesSeen, hexOf, base64, parts, isSign, holdsWords, shapesOf, takeIn,
  judge, judged, plainCss, addresses, rulesOf, pixels, drawnElements, withoutFont,
];
const SCRIPT = [`const emptyBox = ${emptyBox};`, ...FUNCTIONS.map(String)].join("\n").replace(/<\/(script)/gi, "<\\/$1");
const PAGE = `<!doctype html><meta charset="utf-8"><title>easycarouselkit</title><script>\n${SCRIPT}\n</script>`;

module.exports = { PAGE };
