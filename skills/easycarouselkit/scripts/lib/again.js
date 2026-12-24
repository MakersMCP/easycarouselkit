"use strict";

// An earlier carousel, read so that its call can be made again (design 2 and 4.1): the
// values that were given then, and the files of its source/. The folder may have been
// moved, renamed or edited by hand, and it may be somebody else's: so its carousel.json
// is believed for nothing but plain names in its own folder, each file is taken only as
// its size and SHA-256 say, but for the outline, which a person edits, and every value
// passes the checks of a call.

const fs = require("node:fs");
const path = require("node:path");
const calls = require("./call");
const { named, digest, readBytes, readHead, readJson, readText } = require("./files");
const { refusal } = require("./faults");
const { factOf, object, own, textOf } = require("./fontscss");
const { KINDS, SLIDES } = require("./outline");
const { NAME_MOST } = require("./paths");
const { kindOf } = require("./picturefile");
const { UNSHOWN } = require("./unseen");
const version = require("./version");

const KIT = "easycarouselkit";
// One of 35 slides is under 1 MB, and the largest file a run writes into source/ is a
// brand's picture.
const REPORT_MOST = 4 * 1048576;
const FILE_MOST = 64 * 1048576;
const OUTLINE = "source/outline.md";
const FILES_MOST = 5000;

const SHA = /^[0-9a-f]{64}$/;
const HIDES = new RegExp(`[\\u0000-\\u001f\\u007f-\\u009f\\\\:${UNSHOWN}]`, "u");
const ask = "give the folder easycarouselkit made";

// Whether a name is one a run writes into source/: right in it, or in one of its three
// folders, with nothing that leads elsewhere or that no screen shows.
function sourceName(name) {
  const parts = textOf(name).split("/");
  const file = parts.pop();
  return [
    "source", "source/brand", "source/fonts", "source/pictures",
  ].includes(parts.join("/")) && file !== "" && !file.startsWith(".") && !HIDES.test(file) && Buffer.byteLength(file) <= NAME_MOST;
}

const listOf = (value) => (Array.isArray(value) ? value : []);
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
const side = (value) => (Number.isInteger(value) && value > 0 && value < 1e6 ? value : null);

// Which release is later, by its three numbers: more than 0 where `a` is.
function later(a, b) {
  const [x, y] = [a, b].map((text) => text.split(/[.-]/).slice(0, 3).map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// The folder of an earlier carousel, by itself or by its carousel.json.
function folderOf(given) {
  const stat = fs.statSync(given, { throwIfNoEntry: false });
  if (!stat) throw refusal(`There is no earlier carousel ${named(given)}; ${ask}`);
  if (!stat.isDirectory()) {
    if (path.basename(given) !== "carousel.json") throw refusal(`${named(given)} is no earlier carousel; ${ask}, or its carousel.json`);
    return path.dirname(path.resolve(given));
  }
  if (!fs.lstatSync(path.join(given, "carousel.json"), { throwIfNoEntry: false })) throw refusal(
    `${named(given)} holds no carousel.json; ${ask}`,
  );
  return path.resolve(given);
}

// An earlier carousel as contract 11 has it, or a refusal in words that quote nothing
// its file holds but a version of a version's form.
function readCarousel(given) {
  const dir = folderOf(given);
  const said = named(given);
  const json = readJson(path.join(dir, "carousel.json"), REPORT_MOST, "a carousel.json");
  if (own(json, "kit") !== KIT) throw refusal(`${said} is no carousel easycarouselkit made; ${ask}`);
  const made = textOf(own(json, "version"));
  if (!/^\d{1,5}\.\d{1,5}\.\d{1,5}(?:-[0-9a-z.]{1,20})?$/i.test(made)) throw refusal(
    `${said} does not say which easycarouselkit made it; ${ask}`,
  );
  if (later(made, version) > 0) throw refusal(
    `${said} was made by easycarouselkit ${made}, and this is ${version}; update easycarouselkit first`,
  );

  const wrote = (what) => refusal(`The carousel.json of ${said} has ${what} easycarouselkit does not write; ${ask}, as it was`);
  const source = sourceOf(dir, json, said, wrote);
  const has = (name) => (source.has(name) ? path.join(dir, name) : null);

  let call;
  try {
    call = calls.earlier(own(json, "call"));
  } catch (err) {
    throw refusal(`${err.message}; ${ask}, as it was`);
  }
  if (call.logo !== undefined && call.logo !== "none" && (!/^source\/logo\.(?:svg|png)$/.test(call.logo) || !source.has(call.logo))) throw wrote("a logo");

  const outline = has(OUTLINE);
  if (!outline) throw wrote("a list of files without the outline, which");
  let text;
  try {
    text = readText(outline, calls.OUTLINE_MOST, "an outline");
  } catch (err) {
    throw err.code === "ENOENT" ? gone(OUTLINE, said) : err;
  }
  return {
    dir,
    given,
    version: made,
    chrome: factOf(own(json, "chrome"), 100),
    call,
    lang: textOf(own(json, "lang")).length <= 100 && /^[A-Za-z0-9-]*$/.test(textOf(own(json, "lang"))) ? textOf(own(json, "lang")) : "",
    outline: text,
    brand: has("source/brand/brand.json") || has("source/brand/_brand.yml") ? path.join(dir, "source/brand") : null,
    fonts: has("source/fonts/fonts.css") ? path.join(dir, "source/fonts") : null,
    logo: call.logo && call.logo !== "none" ? has(call.logo) : null,
    licenses: licensesOf(json),
    pictures: picturesOf(json, source, dir, wrote),
    slides: slidesOf(json, wrote),
  };
}

// What to do about a file of source/ that is not as the run left it. Whoever changed it
// there wanted another picture, logo or font on the slides, and that is given with the
// call, each as what it is; the copy has to be the run's again, as a change takes it by
// its SHA-256.
const ANEW = [
  ["source/brand/", " and give the folder of the changed brand as brand"],
  ["source/fonts/", " and give the folder of the other fonts as fonts"],
  ["source/pictures/", " and give the new picture, under the name the outline has for it, as pictures"],
  ["source/logo.", " and give the new logo as logo"],
];
function putBack(name) {
  if (name === OUTLINE) return "put it back, or give the words as outline and leave carousel out";
  const [, anew] = ANEW.find(([start]) => name.startsWith(start)) || ["", ""];
  return `put it back as it was${anew}, or make a new carousel of its ${OUTLINE}`;
}
const gone = (name, said) => refusal(`${name} of the earlier carousel ${said} is not there any more; ${putBack(name)}`);

// The files of source/, a Map from each name to { bytes, sha256 }, each looked at once:
// there, a file and no link, nor any folder on its way, of the size and the SHA-256 the
// run wrote. The outline alone may be another by now.
function sourceOf(dir, json, said, wrote) {
  const listed = own(json, "source");
  if (!Array.isArray(listed) || listed.length > FILES_MOST) throw wrote("a list of files");
  const source = new Map();
  for (const one of listed) {
    const [file, bytes, sha256] = [textOf(own(one, "file")), count(own(one, "bytes")), textOf(own(one, "sha256"))];
    if (!sourceName(file) || bytes === null || !SHA.test(sha256) || source.has(file)) throw wrote("the name of a file");
    source.set(file, { bytes, sha256 });
  }
  for (const folder of ["source", "source/brand", "source/fonts", "source/pictures"]) {
    const stat = fs.lstatSync(path.join(dir, folder), { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) throw refusal(`${folder} of the earlier carousel ${said} is no folder of its own; ${ask}, as it was`);
  }
  // What a run would read there by its name, without knowing that it is not that run's.
  for (const folder of ["source/brand", "source/fonts"]) {
    for (const name of fs.existsSync(path.join(dir, folder)) ? fs.readdirSync(path.join(dir, folder)) : []) {
      if (!name.startsWith(".") && /\.(?:json|ya?ml|css|svg|png|woff2?|ttf|otf|ttc)$/i.test(name) && !source.has(`${folder}/${name}`)) throw refusal(`${folder}/${named(name)} of the earlier carousel ${said} was put there after that run; take it away, and give a folder of its own as ${folder === "source/brand" ? "brand" : "fonts"}`);
    }
  }
  for (const [name, { bytes, sha256 }] of source) {
    if (name === OUTLINE) continue;
    const file = path.join(dir, name);
    let is;
    try {
      const { size } = readHead(file, 0, { again: true });
      is = size === bytes ? digest(readBytes(file, FILE_MOST, "a file of an earlier carousel", { again: true })) : "";
    } catch (err) {
      throw err.code === "ENOENT" ? gone(name, said) : err;
    }
    if (is !== sha256) throw refusal(`${name} of the earlier carousel ${said} was changed after that run; ${putBack(name)}`);
  }
  return source;
}

// The pictures of that run, each a file of source/pictures/ with the name its outline
// gave it, and what is known of the person's own file.
function picturesOf(json, source, dir, wrote) {
  const pictures = listOf(own(json, "pictures")).map((one) => {
    const [name, file] = [textOf(own(one, "named")), textOf(own(one, "file"))];
    const known = source.get(file);
    if (!name || name.length > 4096 || !file.startsWith("source/pictures/") || !known || own(one, "sha256") !== known.sha256) throw wrote("a picture");
    const at = path.join(dir, file);
    const type = kindOf(readHead(at, 65536, { again: true }).head);
    if (!["jpeg", "png", "svg"].includes(type)) throw wrote("a picture");
    const user = own(one, "own");
    const sum = textOf(object(user) ? own(user, "sha256") : user);
    return {
      named: name, file: at, type, ...known,
      own: { sha256: SHA.test(sum) ? sum : "", width: side(own(user, "width")), height: side(own(user, "height")) },
    };
  });
  if (new Set(pictures.map((one) => one.named)).size !== pictures.length) throw wrote("a picture");
  return pictures;
}

function slidesOf(json, wrote) {
  const slides = own(json, "slides");
  if (!Array.isArray(slides) || !slides.length || slides.length > SLIDES) throw wrote("a list of slides");
  const texts = (value) => Array.isArray(value) && value.length <= 200 && value.every((one) => typeof one === "string");
  return slides.map((one, at) => {
    const [kind, words, pictures, sha256] = ["kind", "words", "pictures", "sha256"].map((name) => own(one, name));
    if (own(one, "number") !== at + 1 || !KINDS.includes(kind) || !texts(words) || !texts(pictures) || !SHA.test(textOf(sha256))) throw wrote("a slide");
    return { number: at + 1, kind, words: [...words], pictures: [...pictures], sha256 };
  });
}

// What was known of the fonts' licenses, for a source/fonts/ without its fonts.json.
function licensesOf(json) {
  const found = new Map();
  for (const font of listOf(own(own(json, "look"), "fonts")).slice(0, 20)) {
    const license = own(font, "license");
    const family = factOf(own(license, "family"), 100);
    if (!family || found.has(family)) continue;
    const facts = Object.fromEntries([
      "status", "name", "url", "maker", "from",
    ].map((name) => [name, factOf(own(license, name))]));
    const free = own(license, "free");
    found.set(
      family,
      {
        family, ...facts, status: facts.status || "unknown",
        free: factOf(own(free, "family")) ? {
          family: factOf(own(free, "family")), from: factOf(own(free, "from")), license: factOf(own(free, "license")),
        } : null,
      },
    );
  }
  return [...found.values()];
}

// Which slides are not those of the earlier carousel: `drawn` the numbers now of those
// it did not have, `gone` the numbers then of those it had alone. Told by the pictures
// themselves, and where another Chrome drew them, which can move an edge by a hair, by
// their kinds, words and pictures' names: `anew` is true then. A slide that only moved
// to another place is neither, and of two alike each stands for one.
function changed(earlier, slides, chrome) {
  const anew = earlier.chrome !== chrome;
  const key = ({ kind, words, pictures, sha256 }) => (anew ? JSON.stringify([kind, words, pictures]) : sha256);
  const without = (these, those) => {
    const left = new Map();
    for (const one of those) left.set(key(one), (left.get(key(one)) || 0) + 1);
    return these.filter((one) => {
      const rest = left.get(key(one)) || 0;
      left.set(key(one), rest - 1);
      return rest <= 0;
    }).map((one) => one.number);
  };
  return { drawn: without(slides, earlier.slides), gone: without(earlier.slides, slides), anew };
}

module.exports = { readCarousel, changed };
