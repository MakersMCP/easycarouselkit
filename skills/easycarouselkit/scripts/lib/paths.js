"use strict";

// How long a path a run takes can be, and the names it makes. Linux takes no path
// of 4096 bytes or more, as PATH_MAX counts the NUL that ends it, and what a name
// may be is its disk's to say: 255 bytes on ext4, 255 characters of UTF-16 on
// NTFS. So every path a run is given is held to what leaves room for the longest
// path the run then makes or reads inside it, and every name in it to 255
// characters, in three steps: what a value says by itself in build()
// (givenRefusal), which looks at nothing else; what the folder the run starts in
// makes of it (startRefusal); and what the system and the disk take (diskRefusal),
// asked once the parameters are taken, still before any work. After
// easycaptionkit's lib/paths.js. The folder a run makes by default is named from
// the words, which can stand in a file, so it is judged once they are read
// (defaultRefusal).

const fs = require("node:fs");
const path = require("node:path");
const { cut } = require("./params");
const { named, withoutLogin } = require("./files");

const PATH_MOST = 4095;
// The most characters of a name given in a path.
const NAME_MOST = 255;
// The most bytes of a file's name the kit makes from a given one (cleanName).
const MADE_MOST = 120;

// The hidden folder a run works in, in the folder it writes (folder.js).
const WORK_NAME = ".easycarouselkit-work";
// The deepest path a run makes in its folder: a logo of the brand folder, under
// its own name.
const OUT_ROOM = `/${WORK_NAME}/new/source/brand/`.length + NAME_MOST;
// The most of the names that are the kit's own there, which is the room asked of
// the system, so that one with a lower bound than Linux's refuses no folder for a
// name the run does not have.
const OWN_ROOM = `/${WORK_NAME}/new/source/pictures/`.length + MADE_MOST;
// What the kit's default folder may get behind its name.
const DEFAULT_MORE = "-999".length;

const bytes = (text) => Buffer.byteLength(String(text), "utf8");

const AS_FILE = { most: PATH_MOST, what: "a file", why: "the most a system takes" };
const inside = (name, what, why) => ({ most: PATH_MOST - name.length, own: name.length, what, why });
const BOUNDS = {
  file: AS_FILE,
  brand: inside("/brand/brand.json", "a brand kit", "as a run reads brand/brand.json in it"),
  fonts: inside("/fonts.json", "a font kit", "as a run reads fonts.json in it"),
  pictures: inside("", "a folder", "the most a system takes"),
  carousel: inside("/source/outline.md", "an earlier carousel", "as a run reads source/outline.md in it"),
  out: { most: PATH_MOST - OUT_ROOM, own: OWN_ROOM, makes: true, what: "a folder", why: `as a run makes files up to ${OUT_ROOM} bytes deeper in it` },
};

// A path as a refusal here quotes it, and one name of it, which a login can be too.
const quoted = (value) => cut(withoutLogin(value));
const quotedName = (name) => cut(withoutLogin(`//${name}`).slice(2));

const pastBound = (label, value, n, { most, what, why }) => `${label} takes ${what} whose whole path is at most ${most} bytes, ${why}; give one with a shorter path, as this one has ${n}: ${quoted(value)}`;

// Why `value` as it is given is past its bound before it is read as a path, or "":
// a value of 60 MB is refused so, with no whole path made of it.
const tooLong = (label, value, bound) => (bytes(value) > bound.most ? pastBound(label, value, bytes(value), bound) : "");

// A name like https://example.com/outline.md. The kit reads files and loads
// nothing, so an address given where it reads one is refused with what to do.
const ADDRESS = /^[a-z][a-z0-9+.-]*:\/\//i;
const INSTEAD = { "--brand": "make a brand folder from that site with easybrandkit first", "--fonts": "make a font folder from that site with easyfontkit first" };

// What a run says of a file that is no carousel and of one that is no font folder.
const NO_CAROUSEL = (file) => `${named(file)} is no earlier carousel; give the folder easycarouselkit made, or its carousel.json`;
const NO_FONTS = (file) => `${named(file)} is neither a font folder nor its fonts.css; give the folder easyfontkit made`;

// Files whose names give them away as those, told here in the same words: before any
// work, and where a call is judged before a job is made of it, before that job. Any
// other name, as my.carousel or posts-1.2, can be a folder's.
const OTHER_FILES = {
  "--carousel": { words: NO_CAROUSEL, is: (name) => name !== "carousel.json" && /.\.(?:md|json|pdf|png|jpe?g|webp|svg|zip|html|css|txt)$/i.test(name) },
  "--fonts": { words: NO_FONTS, is: (name) => /.\.(?:json|zip|woff2?|ttf|otf)$/i.test(name) },
};
// The last name of a path, of a link without its host, or of an earlier job's file as
// job:<id>/<path>: what stands behind a ? or a # is no part of the name in these two.
function lastName(value) {
  const link = ADDRESS.test(value) || value.startsWith("job:");
  const own = link ? value.replace(/[?#][^]*$/, "").replace(/^(?:[^/:]+:\/\/[^/]*|job:[^/]*)/, "") : value;
  return own.split(/[\\/]/).pop();
}

// The folder a run wrote as the next call gives it: one called deck.pdf is told from a file
// by the slash behind it.
const asCarousel = (dir) => (OTHER_FILES["--carousel"].is(lastName(dir)) ? `${dir}/` : dir);

function refusal(label, value, bound) {
  const early = tooLong(label, value, bound);
  if (early) return early;
  const other = OTHER_FILES[label];
  if (other && other.is(lastName(value))) return other.words(value);
  // A folder made of an address would have it in its name, and a password given in it.
  if (bound.makes && (ADDRESS.test(value) || withoutLogin(value) !== value)) return `${label} takes a folder of this computer, not ${quoted(value)}`;
  if (!bound.makes && ADDRESS.test(value)) return `${label} takes ${bound.what} of this computer, and easycarouselkit loads nothing from an address: ${INSTEAD[label] || "save it first and give its path"}, not ${quoted(value)}`;
  // A name ends at the system's own separator: on Linux and macOS a \ is a letter
  // of it.
  const name = String(value)
    .split(path.sep === "\\" ? /[\\/]/ : "/")
    .find((part) => part.length > NAME_MOST);
  return name ? `${label} holds a name of ${name.length} characters, longer than the ${NAME_MOST} a disk takes for a name; give one with shorter names: ${quotedName(name)}` : "";
}

// Why the disk of the path `value` does not take it, or "": the whole path, with
// the room a run takes in a folder (`own`), longer than the system takes, as macOS
// takes none of 1024 bytes, or a name in it longer than that disk takes. The disk
// is asked with lstat, which answers ENAMETOOLONG where making the file would and
// makes nothing. A name past a folder that is not there is not looked at, so each
// is asked for right under the nearest one that is.
function longForDisk(label, value, { own = 0, makes = false }) {
  const past = (file) => {
    try {
      fs.lstatSync(file);
      return false;
    } catch (err) {
      return err.code === "ENAMETOOLONG";
    }
  };
  const whole = path.resolve(String(value));
  const names = [];
  let at = whole;
  while (!fs.existsSync(at) && path.dirname(at) !== at) {
    names.unshift(path.basename(at));
    at = path.dirname(at);
  }
  const size = bytes(whole);
  const rest = size + own - bytes(at);
  if (past(`${at}${`${path.sep}a`.repeat(rest >> 1)}${"a".repeat(rest % 2)}`)) return `${label} is ${size} bytes as a whole path${own ? `, ${size + own} with what a run ${makes ? "makes" : "reads"} in it` : ""}, longer than the system takes; give one with a shorter path: ${quoted(value)}`;
  // A folder a run makes is made on that disk with every name in it. A file it
  // reads can be on another, as one that is not mounted now, so the first name that
  // is not there says all there is: the file is not there.
  const name = (makes ? names : names.slice(0, 1)).find((each) => past(path.join(at, each)));
  return name === undefined ? "" : `${label} holds a name of ${bytes(name)} bytes, longer than its disk takes; give one with shorter names: ${quotedName(name)}`;
}

// The paths of a call as build() makes it, each with its label and its bound.
const pathsOf = (call) =>
  [
    ["The outline's file", call.outline && call.outline.file, BOUNDS.file],
    ["--brand", call.brand, BOUNDS.brand],
    ["--fonts", call.fonts, BOUNDS.fonts],
    ...(call.pictures || []).map((place) => ["--pictures", place, BOUNDS.pictures]),
    ["--carousel", call.carousel, BOUNDS.carousel],
    ["--logo", call.given.logo === "none" ? null : call.given.logo, BOUNDS.file],
    ["--out", call.out, BOUNDS.out],
  ].filter(([, value]) => value !== null && value !== undefined);

const firstOf = (call, ask) => {
  for (const [label, value, bound] of pathsOf(call)) {
    const why = ask(label, value, bound);
    if (why) return why;
  }
  return "";
};

// Why the paths of a call cannot be taken by what they hold themselves, or "".
const givenRefusal = (call) => firstOf(call, refusal);

// Why no run can start in the folder this one was started in, or "".
function folderRefusal() {
  try {
    process.cwd();
    return "";
  } catch (err) {
    if (err.code === "ENOENT") return "The folder easycarouselkit was started in is not there any more: run it from one that is there";
    if (["ENOBUFS", "ERANGE", "ENAMETOOLONG"].includes(err.code)) return "The folder easycarouselkit was started in has a path longer than the system takes: run it from a folder nearer the root";
    return `The system does not give the path of the folder easycarouselkit was started in (${err.code || err.message}): run it from another folder`;
  }
}

// Why a call cannot start in the folder the run was started in, or "": that folder
// itself, or the whole path one of its paths has from there.
const startRefusal = (call) =>
  folderRefusal() ||
  firstOf(call, (label, value, bound) => {
    const size = bytes(path.resolve(String(value)));
    return size > bound.most ? pastBound(label, value, size, bound) : "";
  });

const diskRefusal = (call) => firstOf(call, longForDisk);

// Why the folder a run would make by default cannot be made where the run was
// started, or "": asked once the words are read, before Chrome starts.
function defaultRefusal(name) {
  const whole = path.resolve(name);
  const most = BOUNDS.out.most - DEFAULT_MORE;
  if (bytes(whole) > most) return `The folder a run makes here by default has a whole path of ${bytes(whole)} bytes, and a run takes one of ${most} at most, as it makes files up to ${OUT_ROOM} bytes deeper in it; give --out a folder with a shorter path: ${cut(whole)}`;
  return longForDisk("The folder a run makes here by default", name, BOUNDS.out);
}

// ─── names the kit makes ──────────────────────────────────────────────────

// Accents come off Latin letters alone (café, şarkı). In other scripts the marks on
// a letter are part of it, as the voiced mark of a kana and the vowel signs of
// Hindi are, and a Korean syllable stays one letter, so that the name is the one a
// person types.
const plain = (text) => text.normalize("NFKD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").replace(/ı/g, "i").normalize("NFC");

// The letters and digits of `text` in any script, small, all else a dash, and "/"
// and "." too, as the words may be "TCP/IP" or "Node.js". Cut at a word after at
// most 40 letters, and a first word that is longer cut itself. "" where no letter
// and no digit is left.
const SLUG_LETTERS = 40;
function slug(text) {
  const words = plain(plain(String(text)).toLowerCase())
    .split(/(?:[^\p{L}\p{N}\p{M}]\p{M}*)+/u)
    .map((word) => word.replace(/^\p{M}+/u, ""))
    .filter(Boolean);
  let out = "";
  for (const word of words) {
    const longer = out ? `${out}-${word}` : word;
    if (Array.from(longer).length > SLUG_LETTERS) break;
    out = longer;
  }
  return out || Array.from(words[0] || "").slice(0, SLUG_LETTERS).join("");
}

// The folder a run makes where none is given, from the first words drawn.
const defaultName = (words) => `easycarouselkit-${slug(words) || "slides"}`;

// Names of Windows' devices, which no file there may have.
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

// The name a copy of a given file gets in source/: that of `file` with letters,
// digits, dots, dashes and underscores alone, with `ending` in place of its own, as
// ".jpg" where a picture went on as one, and no longer than MADE_MOST bytes. `taken`
// is a Set of the names given so far, in small letters, as a Mac and Windows take
// a name in capitals for the same: the name gets -2 and on where it is there, and
// is put into the set.
function cleanName(file, { ending = path.extname(file), taken = new Set() } = {}) {
  const tail = (/^\.[a-z0-9]{1,9}$/.exec(ending.toLowerCase()) || [""])[0];
  let stem = "";
  const own = path.basename(file, path.extname(file)).normalize("NFC").replace(/[^\p{L}\p{N}\p{M}._-]+/gu, "-").replace(/^[-._\p{M}]+|[-._]+$/gu, "");
  for (const letter of own) {
    if (bytes(stem + letter) > MADE_MOST - tail.length - DEFAULT_MORE) break;
    stem += letter;
  }
  if (!stem || DEVICE.test(stem.split(".")[0])) stem = `file${stem && `-${stem}`}`;
  for (let n = 1; ; n++) {
    const name = `${stem}${n === 1 ? "" : `-${n}`}${tail}`;
    if (taken.has(name.toLowerCase())) continue;
    taken.add(name.toLowerCase());
    return name;
  }
}

module.exports = { PATH_MOST, NAME_MOST, MADE_MOST, WORK_NAME, OUT_ROOM, BOUNDS, ADDRESS, NO_CAROUSEL, NO_FONTS, asCarousel, tooLong, givenRefusal, startRefusal, diskRefusal, defaultRefusal, slug, defaultName, cleanName };
