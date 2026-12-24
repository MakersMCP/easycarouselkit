"use strict";

// The pictures of a carousel: which file an outline's name stands for (findPictures,
// before any browser), and each file made ready for a slide, once, in a page of its
// own (preparePictures, design 4.3). An outline can be somebody else's text, so a name
// in it opens nothing but a file in a place the person gave.

const fs = require("node:fs");
const path = require("node:path");
const { digest, named, readBytes, readHead, sizeText } = require("./files");
const { fault, note } = require("./faults");
const { cut } = require("./params");
const { ADDRESS, NAME_MOST, cleanName } = require("./paths");
const { KINDS, kindOf, otherKind, measure, tooLarge } = require("./picturefile");
const { PAGE } = require("./pictures-page");
const { count, grouped, list, shown } = require("./text");

// What a picture's file may hold; its pixels are judged in picturefile.js.
const BYTES_MOST = 64 * 1048576;
const SVG_MOST = 8 * 1048576;
const SVG_PARTS = 20_000;
// How much of a file is read to tell what it is. A photo's size can stand behind its
// EXIF part, and then the rest is read.
const HEAD = 1 << 20;

// The largest sides of a prepared one: twice the slide's width and twice the height of
// the longest shape, and for one that fills its slide, of which a part is cut away,
// more on its longer side.
const SIDES = { wide: 2160, high: 3840 };
const FILLS = { wide: 3840, high: 3840 };

// How long one may take: 50 million pixels as a PNG are read, drawn and written twice.
const PREPARE = 180_000;

// ─── finding them ─────────────────────────────────────────────────────────

// Why a name of the outline is not looked for at all, or "". What to do comes with it.
const ADVICE = "give its folder as pictures and write its name in there";
function refusedName(name) {
  const said = shown(cut(name, 120));
  if (/^(?:data|blob|javascript):/i.test(name)) return "a picture is written into the outline itself, and only files are taken; save it as one and give its folder as pictures";
  if (/^file:/i.test(name)) return `${said} is an address of a file; ${ADVICE}`;
  if (ADDRESS.test(name) || name.startsWith("//")) return `${said} is not loaded; save the picture and give its folder as pictures`;
  if (/^(?:[/\\~]|[a-z]:[\\/])/i.test(name)) return `${said} is a whole path; ${ADVICE}`;
  if (name.split(/[\\/]/).includes("..")) return `${said} leads out of its folder; ${ADVICE}`;
  return "";
}

// A name as one is compared where it is not there letter for letter: composed as NFC,
// which a Mac's disk may have taken apart, and with every kind of space as one, as
// macOS writes a narrow one (U+202F) before AM and PM.
const folded = (name) => name.normalize("NFC").replace(/[\s\u00a0\u180e\u2000-\u200b\u202f\u205f\u3000\ufeff]+/g, " ");

// "%20" and the like as the letters they stand for, or the name as it is where a % in
// it is no such thing.
function decoded(name) {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

// What looks names up in one folder. Each folder is listed once, and only where a name
// is not there as written.
function finder(place) {
  const root = fs.realpathSync(place);
  const listed = new Map();
  const near = (dir, part) => {
    if (!listed.has(dir)) {
      const names = new Map();
      try {
        for (const one of fs.readdirSync(dir).sort()) if (!names.has(folded(one))) names.set(folded(one), one);
      } catch {
        // No folder, or one that may not be read: nothing is found in it.
      }
      listed.set(dir, names);
    }
    return listed.get(dir).get(folded(part));
  };
  const there = (file) => {
    try {
      fs.lstatSync(file);
      return true;
    } catch {
      return false;
    }
  };
  // The whole path of a file by a name from the place, its links followed, "" where
  // there is none, or null where a link in it leads out of the place.
  return (name) => {
    let at = root;
    for (const part of name.split("/").filter((one) => one && one !== ".")) {
      if (part.includes("\0") || part.length > NAME_MOST) return "";
      const exact = path.join(at, part);
      const other = there(exact) ? part : near(at, part);
      if (other === undefined) return "";
      try {
        at = fs.realpathSync(path.join(at, other));
      } catch {
        return "";
      }
      const rel = path.relative(root, at);
      if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
    }
    return at === root ? "" : at;
  };
}

// The places of a call: the folders names are looked for in, a file standing for its
// own, and the files that were given themselves: each once with the name it was given
// by, and all in their order, one that was given twice there twice.
function openPlaces(places, faults) {
  const finders = [];
  const files = new Map();
  const inOrder = [];
  const known = new Set();
  for (const place of places) {
    let stat;
    try {
      stat = fs.statSync(place);
    } catch {
      faults.push(fault(`There is no folder and no file ${named(place)} to take pictures from`));
      continue;
    }
    if (!stat.isDirectory()) {
      const real = fs.realpathSync(place);
      if (!files.has(real)) files.set(real, path.basename(place));
      inOrder.push(real);
    }
    const dir = stat.isDirectory() ? place : path.dirname(place);
    const real = fs.realpathSync(dir);
    if (known.has(real)) continue;
    known.add(real);
    finders.push(finder(dir));
  }
  return { finders, files, inOrder };
}

// Every picture the slides name, in order, each name once with the slide it is first
// in: { name, at: { slide, line, kind }, fill }.
function picturesNamed(slides) {
  const all = new Map();
  for (const slide of slides) {
    for (const picture of [slide.picture, ...(slide.halves || []).map((half) => half.picture)]) {
      if (!picture) continue;
      const before = all.get(picture.name);
      if (before) before.fill = before.fill || Boolean(picture.fill);
      else all.set(
        picture.name,
        { name: picture.name, fill: Boolean(picture.fill), at: { slide: slide.number, line: picture.line, kind: slide.kind } },
      );
    }
  }
  return [...all.values()];
}

// Pictures that were given and are on no slide: whoever gives one means it to be seen.
// What else lies in a folder that was given is nobody's word, and is told only where no
// slide names a picture at all.
function unusedNote(names) {
  if (!names.length) return note("picture", "Pictures were given, and the outline names none; write ![what it shows](file.png) where one goes.");
  const said = names.slice(0, 6).map((name) => shown(cut(name, 60)));
  const [is, it] = names.length === 1 ? ["was given and is", "it"] : ["were given and are", "them"];
  return note(
    "picture",
    `${list(said)}${names.length > 6 ? " and others" : ""} ${is} on no slide, as the outline does not name ${it}; write ![what it shows](${shown(names[0])}) where it goes.`,
  );
}

// Finds the file of each picture and tells what it is (contract 10): in the places of
// the call, then among an earlier carousel's by the name its outline gave them, then
// in the folder the run started in. Files that were given under names no outline has,
// as a service that fetched them names them, are taken in their order where just as
// many names are found nowhere; one that was given twice stands for two of them, or for
// the one there is.
function findPictures(slides, { places, earlier = null }) {
  const faults = [];
  const notes = [];
  const files = new Map();
  const wanted = picturesNamed(slides);
  // Judged also where no slide names a picture, so that a place that is not there never
  // passes in silence.
  const first = openPlaces(places.first, faults);
  if (!wanted.length) {
    if (places.first.length) notes.push(unusedNote([...first.files.values()]));
    return { faults, notes, files };
  }
  const last = places.last === null ? { finders: [] } : openPlaces([places.last], faults);
  const old = new Map((earlier ? earlier.pictures : []).map((one) => [one.named, one]));
  // The first place that has it, by the name as written and then as decoded.
  const lookUp = (finders, name) => {
    let out = false;
    for (const each of new Set([name, decoded(name)])) {
      if (each !== name && refusedName(each)) continue;
      for (const find of finders) {
        const file = find(each);
        if (file) return file;
        out = out || file === null;
      }
    }
    return out ? null : "";
  };

  const got = new Map();
  const gone = [];
  const outside = [];
  for (const one of wanted) {
    const wrong = refusedName(one.name);
    if (wrong) {
      faults.push(fault(wrong, one.at));
      continue;
    }
    const here = lookUp(first.finders, one.name);
    const there = here || (old.has(one.name) ? "" : lookUp(last.finders, one.name));
    if (there) got.set(one.name, { file: there, kept: null });
    else if (old.has(one.name)) got.set(one.name, { file: old.get(one.name).file, kept: old.get(one.name) });
    else if (here === null || there === null) outside.push(one);
    else gone.push(one);
  }
  for (const one of outside) faults.push(
    fault(`${shown(cut(one.name, 120))} is a link that leads out of its folder; put the picture itself there`, one.at),
  );

  const taken = new Set([...got.values()].map((one) => one.file));
  const left = [...first.files.keys()].filter((file) => !taken.has(file));
  const inOrder = first.inOrder.filter((file) => !taken.has(file));
  const row = [inOrder, left].find((files) => files.length === gone.length);
  if (gone.length && row && !outside.length) {
    gone.forEach((one, at) => got.set(one.name, { file: row[at], kept: null }));
    notes.push(
      note(
        "picture",
        `${row.length === 1 ? "The picture given has a name of its own, so it was taken for the one" : "The pictures given have names of their own, so they were taken in their order for those"} the outline names: ${list(gone.slice(0, 6).map((one, at) => `${shown(cut(path.basename(row[at]), 60))} for ${shown(cut(one.name, 60))}`))}${gone.length > 6 ? ", and so on" : ""}.`,
      ),
    );
  } else {
    const where = whereNot(places, { gone: gone.length, left: inOrder.length, file: first.files.size > 0 });
    for (const one of gone) faults.push(fault(`${shown(cut(one.name, 120))} is not ${where}`, one.at));
    // A second file of a name the outline has: the first was taken for it.
    const said = new Set([...got.keys()].flatMap((name) => [name, decoded(name)]).map((name) => folded(path.posix.basename(name))));
    const names = left.map((file) => first.files.get(file));
    const twins = names.filter((name) => said.has(folded(name)));
    if (twins.length) notes.push(
      note("picture", `More than one picture given has the name ${shown(cut(twins[0], 60))}, and the first was taken; give each a name of its own.`),
    );
    if (twins.length < names.length) notes.push(unusedNote(names.filter((name) => !twins.includes(name))));
  }

  const kept = [];
  for (const { name, at, fill } of wanted) {
    const one = got.get(name);
    if (!one) continue;
    const told = judgeFile(name, one.file);
    if (told.wrong) {
      faults.push(fault(told.wrong, at));
      continue;
    }
    if (one.kept) kept.push(name);
    files.set(name, { named: name, file: one.file, type: told.type, size: told.size, fill, kept: one.kept, at });
  }
  if (kept.length) notes.push(
    note(
      "picture",
      `${kept.length === 1 ? "One picture comes" : `${grouped(kept.length)} pictures come`} from the earlier carousel: ${list(kept.slice(0, 6).map((name) => shown(cut(name, 60))))}${kept.length > 6 ? " and others" : ""}.`,
    ),
  );
  return { faults, notes, files };
}

// Where a picture is not, and what to do. Where files were given that the outline does
// not name, both numbers are told, as such files are taken only when they are the same.
function whereNot({ first, last }, { gone, left, file }) {
  const folder = "give the folder it lies in as pictures";
  const others = left
    ? `, or one file for ${gone === 1 ? "it" : `each of the ${grouped(gone)} pictures missing, in the outline's order`}: ${left === 1 ? "1 with another name was" : `${grouped(left)} with other names were`} given`
    : "";
  if (first.length > 1) return `in any of the ${grouped(first.length)} places given; ${folder}${others}`;
  if (first.length) return `${file ? "beside" : "in"} ${named(first[0])}; ${folder}${others}`;
  return `${last === null ? "in the earlier carousel" : "in the folder the run started in"}; ${folder}`;
}

// { type, size } of a picture's file, or { wrong }, what is wrong with it and what to
// do. Read by its head, so a film of 4 GB by a picture's name is not.
function judgeFile(name, file) {
  const said = shown(cut(name, 120));
  try {
    const { head, size } = readHead(file, HEAD, { again: true });
    const type = kindOf(head);
    if (!type) return {
      wrong: `${said} is ${otherKind(head) || "no picture"}, and a slide takes JPEG, PNG, WebP, GIF, AVIF or SVG; give it as JPEG or PNG`,
    };
    const most = type === "svg" ? SVG_MOST : BYTES_MOST;
    if (size > most) return {
      wrong: `${said} holds more than the ${sizeText(most)} ${type === "svg" ? "an .svg" : "a picture"} may; give a smaller one`,
    };
    if (type === "svg") return { type, size };
    const sides = measure(head, type) || (size > head.length ? measure(readBytes(file, most, "a picture", { again: true }), type) : null);
    if (!sides) return { wrong: `${said} ${CUT_OFF}` };
    if (tooLarge(sides)) return { wrong: `${said} has ${tooLarge(sides)}; give a smaller one` };
    return { type, size };
  } catch (err) {
    if (!err.faults) throw err;
    // By its name in the outline: the whole path is the computer's.
    return { wrong: `${said} cannot be read: ${err.message.slice(err.message.lastIndexOf(": ") + 2)}` };
  }
}

const CUT_OFF = "is cut off or no picture Chrome can draw; give it as JPEG or PNG";

// ─── making them ready ────────────────────────────────────────────────────

// Each file found, made ready one after the other, and the brand's logo looked at
// (contract 10). Every picture gets a page of its own, which goes with all the memory
// that was asked for in it.
async function preparePictures(browser, found, brand) {
  const faults = [];
  const notes = [];
  const keep = [];
  const pictures = new Map();
  const taken = new Set();
  const done = new Map();
  const moving = [];
  for (const [name, one] of found.files) {
    // Two names of one file, as a.png and ./a.png, are one picture in source/.
    const key = `${one.fill} ${one.file}`;
    if (!done.has(key)) done.set(key, await ready(browser, one, taken));
    const { wrong, picture } = done.get(key);
    if (wrong) {
      faults.push(fault(`${shown(cut(name, 120))} ${wrong}`, one.at));
      pictures.set(name, null);
      continue;
    }
    if (!keep.some((kept) => kept.file === picture.file)) keep.push({ file: picture.file, bytes: picture.bytes });
    if (picture.moving) moving.push(name);
    pictures.set(name, { ...picture, named: name });
  }
  if (moving.length) notes.push(
    note(
      "picture",
      `${list(moving.slice(0, 6).map((name) => shown(cut(name, 60))))}${moving.length > 6 ? " and others" : ""} ${moving.length === 1 ? "moves, and its slide has its" : "move, and their slides have their"} first picture.`,
    ),
  );
  const logo = await readyLogo(browser, brand, faults, notes);
  return { faults, notes, keep, pictures, logo };
}

// Runs `work` on a page with one file beside it.
async function withPage(browser, bytes, mime, work) {
  const page = await browser.openPage(PAGE, { width: 320, height: 320, files: { in: { bytes, mime } } });
  try {
    return await work((name, value) => page.evaluate(`${name}(${JSON.stringify(value)})`, PREPARE));
  } finally {
    await page.close();
  }
}

// One picture: { picture }, or { wrong }, the end of the sentence that begins with its
// name.
async function ready(browser, { named: name, file, type, fill, kept }, taken) {
  const bytes = readBytes(file, type === "svg" ? SVG_MOST : BYTES_MOST, "a picture", { again: true });
  const { mime, ending } = KINDS[type];
  const into = (end) => `source/pictures/${cleanName(kept ? path.basename(kept.file) : name, { ending: end, taken })}`;
  const sha256 = digest(bytes);
  // One of the earlier carousel is taken as it is, byte for byte, so that its slide
  // comes out the same. The file is asked once more here for what carousel.json says.
  if (kept && sha256 !== kept.sha256) return { wrong: "is not the file the earlier carousel wrote any more; give the picture itself" };
  return withPage(browser, bytes, mime, async (ask) => {
    if (type === "svg") {
      const size = await judgeSvg(ask);
      if (size.why) return { wrong: size.why };
      const seen = await ask("look", sidesOf(size));
      if (seen.refused) return { wrong: "is no picture Chrome can draw; export it as PNG" };
      const { edge, flat, solid, sides, clear } = seen;
      return {
        picture: {
          named: name, file: into(ending), type, mime, bytes, ...size, own: { sha256: kept ? kept.own.sha256 : sha256, ...size }, edge,
          flat, solid, sides, clear, moving: false,
        },
      };
    }
    if (kept) {
      const seen = await ask("look", null);
      if (seen.refused) return { wrong: CUT_OFF };
      const { width, height, edge, flat, solid, sides, clear } = seen;
      // A carousel.json that does not tell the sides of the person's own file: those of
      // the copy then, which are its own but for a larger one.
      const own = { sha256: kept.own.sha256, width: kept.own.width || width, height: kept.own.height || height };
      return {
        picture: { named: name, file: into(ending), type, mime, bytes, width, height, own, edge, flat, solid, sides, clear, moving: false },
      };
    }
    const made = await ask("prepare", fill ? FILLS : SIDES);
    if (made.refused) return { wrong: CUT_OFF };
    const { data, own, ...facts } = made;
    return {
      picture: {
        named: name, file: into(KINDS[made.type].ending), mime: KINDS[made.type].mime, bytes: Buffer.from(data, "base64"), ...facts,
        own: { sha256, ...own }, moving: measure(bytes, type).moving,
      },
    };
  });
}

// The sides an .svg is looked at with: its own ratio within 640 by 640.
function sidesOf({ width, height }) {
  const share = 640 / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * share)), height: Math.max(1, Math.round(height * share)) };
}

// { width, height } of an .svg, or { why } it is not drawn. The pictures of pixels in
// it are told here as any other is.
async function judgeSvg(ask) {
  const { inside = [], ...told } = await ask("judge", { most: SVG_PARTS });
  if (told.why) return told;
  for (const each of inside) {
    const bytes = Buffer.from(each, "base64");
    const type = kindOf(bytes);
    if (!KINDS[type] || type === "svg") return { why: "holds a picture that is none a slide takes; export it as PNG" };
    const sides = measure(bytes, type);
    if (!sides) return { why: "holds a picture that is cut off; export it as PNG" };
    if (tooLarge(sides)) return { why: `holds a picture of ${tooLarge(sides)}; put a smaller one into it` };
  }
  return told;
}

// The logo's files as the look gets them, each with its size and its parts, or null
// where none is left. An .svg of a brand folder that no slide can have gives way to
// the .png beside it, which carries its own ground; one given by hand is a fault.
async function readyLogo(browser, brand, faults, notes) {
  if (!brand || !brand.logo) return null;
  const files = [];
  const left = [];
  const swapped = [];
  for (const logo of brand.logo.files) {
    const got = await seenLogo(browser, logo);
    if (!got.why) files.push(got.file);
    else if (brand.logoFile) {
      faults.push(fault(`The logo ${shown(cut(logo.named, 120))} ${got.why}`));
    } else {
      const other = logo.instead && (await seenLogo(browser, logo.instead));
      if (other && !other.why) {
        files.push(other.file);
        swapped.push({ logo, why: got.why });
      } else left.push({ logo, why: got.why });
    }
  }
  // The reason without what to do. A number has a comma of its own, as 32,001.
  const reason = (why) => why.split(/[;,] /)[0];
  if (swapped.length) {
    const [{ logo, why }] = swapped;
    const instead = shown(path.basename(logo.instead.file));
    const ground = logo.instead.ground ? `, on the ground it was cut from (${logo.instead.ground}) and on no other` : "";
    const others = swapped.length > 1 ? ` So have ${count(swapped.length - 1, "other logo")}.` : "";
    const words = `The brand's logo ${shown(logo.named)} ${reason(why)}, so the slides have ${instead} in its place${ground}.${others}`;
    notes.push(note("brand", words));
  }
  if (left.length) {
    const [{ logo, why }] = left;
    const others = left.length > 1 ? `, and so ${left.length === 2 ? "is another" : `are ${left.length - 1} others`}` : "";
    const rest = files.length ? "The slides have the others." : "The slides have no logo; give one as logo.";
    notes.push(note("brand", `The brand's logo ${shown(logo.named)} ${reason(why)}, so it is left out${others}. ${rest}`));
  }
  return files.length ? { files } : null;
}

async function seenLogo(browser, { file, type, mime, bytes, ground }) {
  const sides = type === "png" ? measure(bytes, type) : null;
  if (type === "png" && !sides) return { why: "is cut off" };
  if (sides && tooLarge(sides)) return { why: `has ${tooLarge(sides)}; give a smaller one` };
  return withPage(browser, bytes, mime, async (ask) => {
    const size = sides ? { width: sides.width, height: sides.height } : await judgeSvg(ask);
    if (size.why) return size;
    const seen = await ask("parts", size);
    if (seen.refused) return { why: "is cut off or no picture Chrome can draw" };
    if (!seen.parts.length) return { why: "shows nothing" };
    return { file: { file, mime, bytes, ...size, ground, one: seen.one, parts: seen.parts } };
  });
}

module.exports = { BYTES_MOST, SVG_MOST, findPictures, preparePictures };
