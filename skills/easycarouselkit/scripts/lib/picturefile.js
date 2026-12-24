"use strict";

// What a picture's file is, told by its bytes and never by its name: its kind, its
// pixels and whether it moves, before anything decodes it. A file of a few KB can ask
// for gigabytes of pixels, so these are asked here and not of Chrome.

const { grouped } = require("./text");

const KINDS = {
  jpeg: { mime: "image/jpeg", ending: ".jpg" },
  png: { mime: "image/png", ending: ".png" },
  webp: { mime: "image/webp", ending: ".webp" },
  gif: { mime: "image/gif", ending: ".gif" },
  avif: { mime: "image/avif", ending: ".avif" },
  svg: { mime: "image/svg+xml", ending: ".svg" },
};

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ascii = (bytes, from, to) => bytes.toString("latin1", from, to);

// The brands of the box a HEIF file starts with, its major one first, or [].
function heifBrands(head) {
  if (head.length < 16 || ascii(head, 4, 8) !== "ftyp") return [];
  const end = Math.min(head.length, head.readUInt32BE(0));
  const brands = [ascii(head, 8, 12)];
  for (let at = 16; at + 4 <= end; at += 4) brands.push(ascii(head, at, at + 4));
  return brands;
}

// "jpeg", "png", "webp", "gif", "avif" or "svg" by a file's first bytes, or "".
function kindOf(head) {
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  if (head.subarray(0, 8).equals(PNG)) return "png";
  if (/^GIF8[79]a/.test(ascii(head, 0, 6))) return "gif";
  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP") return "webp";
  if (heifBrands(head).some((brand) => brand === "avif" || brand === "avis")) return "avif";
  return isSvg(head) ? "svg" : "";
}

// What a file is that is no picture for a slide, as a person calls it, or "".
const OTHERS = [
  [/^(?:II\*\0|MM\0\*)/, "a TIFF"],
  [/^BM/, "a BMP"],
  [/^%PDF-/, "a PDF"],
  [/^8BPS/, "a Photoshop file"],
  [/^\0\0\u0001\0/, "an icon file"],
  [/^(?:\u00ff\n|\0\0\0\u000cJXL )/, "a JPEG XL"],
  [/^\0\0\0\u000cjP {2}/, "a JPEG 2000"],
  [/^(?:\u001f\u008b|PK\u0003\u0004)/, "a packed file"],
];
function otherKind(head) {
  if (heifBrands(head).some((brand) => /^(?:hei[cxms]|hev[cxms]|mif1|msf1)$/.test(brand))) return "a HEIC photo";
  if (["ftyp", "moov"].includes(ascii(head, 4, 8))) return "a film";
  const start = ascii(head, 0, 16);
  return (OTHERS.find(([pattern]) => pattern.test(start)) || ["", ""])[1];
}

// Whether bytes begin as an .svg does: its root first, but for a byte order mark, the
// XML line, comments and a document type. UTF-16 is not looked for: no tool the kit
// knows writes it.
function isSvg(bytes) {
  let text = bytes.subarray(0, 65536).toString("utf8").replace(/^\ufeff/, "");
  for (;;) {
    const rest = text.replace(/^\s+/, "").replace(/^<\?[^>]*\?>|^<!--[\s\S]*?-->|^<!DOCTYPE[^>[]*(?:\[[^\]]*\]\s*)?>/i, "");
    if (rest === text) break;
    text = rest;
  }
  return /^<(?:[\w-]+:)?svg[\s/>]/.test(text);
}

// ─── pixels ───────────────────────────────────────────────────────────────

// { width, height, moving } of a picture's bytes, or null where they do not say, as in
// one that is cut off before it does. `bytes` may be the start of the file alone: then
// null means that more of it is needed. The sides are as stored, before a photo is
// turned as its EXIF says.
function measure(bytes, type) {
  const size = { jpeg, png, gif, webp, avif }[type](bytes);
  return size && size.width > 0 && size.height > 0 ? size : null;
}

// The most pixels a picture may have, and the most on one side. 50 million take Chrome
// some 200 MB to open. A side of 32,000 leaves at most 1,562 for the other, a strip
// that stands 53 px high across a slide. Chrome opened one of 200,000 and none of
// 1,225,000, of which it says no more than of a broken file.
const PIXELS_MOST = 50_000_000;
const SIDE_MOST = 32_000;

// Why a picture of these sides is too large, in words that go on from its name and
// "has", or "".
function tooLarge({ width, height }) {
  let bound = "";
  if (Math.max(width, height) > SIDE_MOST) bound = `a side may have ${grouped(SIDE_MOST)}`;
  else if (width * height > PIXELS_MOST) bound = `a picture may have ${PIXELS_MOST / 1e6} million`;
  return bound && `${grouped(width)} by ${grouped(height)} pixels, and ${bound}`;
}

// From one marker to the next up to the first frame's own; a small picture inside the
// EXIF part lies in a part that is stepped over.
function jpeg(b) {
  let at = 2;
  while (at + 9 <= b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return null;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return {
      height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7), moving: false,
    };
    const length = b.readUInt16BE(at + 2);
    if (length < 2) return null;
    at += 2 + length;
  }
  return null;
}

// The frames of a moving one are told before its first pixels.
function png(b) {
  if (b.length < 33 || ascii(b, 12, 16) !== "IHDR") return null;
  const size = { width: b.readUInt32BE(16), height: b.readUInt32BE(20), moving: false };
  for (let at = 8; at + 12 <= b.length; at += 12 + b.readUInt32BE(at)) {
    const name = ascii(b, at + 4, at + 8);
    if (name === "IDAT" || name === "IEND") break;
    if (name === "acTL" && b.readUInt32BE(at + 8) > 1) return { ...size, moving: true };
  }
  return size;
}

// It moves where a second picture comes after the first: from block to block.
function gif(b) {
  if (b.length < 13) return null;
  const size = { width: b.readUInt16LE(6), height: b.readUInt16LE(8), moving: false };
  const table = (flags) => (flags & 0x80 ? 3 << ((flags & 7) + 1) : 0);
  const past = (at) => {
    while (at < b.length && b[at]) at += b[at] + 1;
    return at + 1;
  };
  let pictures = 0;
  for (let at = 13 + table(b[10]); at < b.length; ) {
    if (b[at] === 0x21) at = past(at + 2);
    else if (b[at] === 0x2c && at + 10 < b.length) {
      if (++pictures > 1) return { ...size, moving: true };
      at = past(at + 11 + table(b[at + 9]));
    } else break;
  }
  return size;
}

function webp(b) {
  if (b.length < 30) return null;
  const part = ascii(b, 12, 16);
  if (part === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, moving: false };
  if (part === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, moving: false };
  }
  return part === "VP8X" ? { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1, moving: (b[20] & 2) !== 0 } : null;
}

// The largest of the sizes its `ispe` boxes give: a photo in tiles has one for a tile
// and one for the whole.
function avif(b) {
  let size = null;
  for (let at = b.indexOf("ispe"); at !== -1 && at + 16 <= b.length; at = b.indexOf("ispe", at + 4)) {
    const [width, height] = [b.readUInt32BE(at + 8), b.readUInt32BE(at + 12)];
    if (!size || width * height > size.width * size.height) size = { width, height };
  }
  return size && { ...size, moving: heifBrands(b).includes("avis") };
}

module.exports = { KINDS, kindOf, otherKind, isSvg, measure, tooLarge };
