"use strict";

// The brand: its colors, fonts and logo, from the folders of easybrandkit and
// easyfontkit, from an earlier carousel's source/, which holds both, or from this
// computer (design 2 and 9). After easycaptionkit's lib/look.js. What is read here can
// be somebody else's work: of brand.json, _brand.yml and fonts.css no value is taken
// in another form than the kits write, a file is taken only beside them by a plain
// name, and nothing is opened because a text in them names it.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { leftBehind } = require("./call");
const { parse, rgb, contrast, ratio, isDark, wordsOn, WHITE, READS } = require("./color");
const { turned, unused, pale } = require("./look");
const { named, readBytes, readText, readJson, sizeText } = require("./files");
const { note, refusal } = require("./faults");
const { readFont } = require("./fontfile");
const { readFontsCss, licenseOf, fontsCss, fontsJson, sameName, familyOf, factOf, object, own, textOf } = require("./fontscss");
const { cleanName, NAME_MOST } = require("./paths");
const { KINDS, kindOf } = require("./picturefile");
const { findProgram, wholePath } = require("./program");
const { trackFolder, untrackFolder, removeFolder } = require("./running");
const { makeTemp, isOurs, forgetTemp } = require("./temp");
const { grouped, list, shown } = require("./text");
const { UNSHOWN } = require("./unseen");

// What brand.json or _brand.yml may hold.
const TEXT_MOST = 8 * 1048576;
// A logo's file: an .svg as large as pictures.js reads one, any other as a picture.
const LOGO_MOST = { svg: 8 * 1048576, png: 64 * 1048576 };
// The most of what one brand gives, more than any page has.
const COLORS_MOST = 64;
const LOGOS_MOST = 8;
// All the font files of a carousel together. They go into source/ and into the page.
const FONTS_MOST = 128 * 1048576;

// The kit's own weights: those that Chrome draws a font of this computer with, and of
// a font file what it has nearest to them.
const TITLE = 700;
const SYSTEM = { title: { family: "system-ui", weight: TITLE }, body: { family: "system-ui", weight: 500, strong: 700 } };

// ─── the two files of a brand folder ──────────────────────────────────────

const exists = (file) => Boolean(fs.lstatSync(file, { throwIfNoEntry: false }));

// The folder of a brand and its two files, those that are there: the folder itself,
// or either file in its place. A run of easybrandkit with a list of steps leaves the
// kit in brand/.
function filesOf(given) {
  const stat = fs.statSync(given, { throwIfNoEntry: false });
  if (!stat) throw refusal(`There is no brand folder ${named(given)}; give the folder easybrandkit made`);
  const names = ["brand.json", "_brand.yml"];
  if (!stat.isDirectory()) {
    if (!names.includes(path.basename(given))) throw refusal(
      `${named(given)} is neither a brand folder nor its brand.json or _brand.yml; give the folder easybrandkit made`,
    );
    return { dir: path.dirname(given), names: names.filter((name) => exists(path.join(path.dirname(given), name))) };
  }
  for (const dir of [given, path.join(given, "brand")]) {
    const there = names.filter((name) => exists(path.join(dir, name)));
    if (there.length) return { dir, names: there };
  }
  throw refusal(`${named(given)} holds no brand.json and no _brand.yml; give the folder easybrandkit made`);
}

// A brand.yml as far as its keys and texts go: each text by the path of its keys, as
// "color.palette.logo". Its lists are passed over, as the kit needs none.
const YAML_LINE = /^( *)(?:"([^"\\]{1,100})"|([\w-]{1,100})) *:(?: +(.*))?$/;
function yamlTexts(text) {
  const found = new Map();
  let open = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = YAML_LINE.exec(raw.trimEnd());
    if (!line) continue;
    const [, space, quoted, plain, rest] = line;
    const key = quoted === undefined ? plain : quoted;
    open = open.filter((one) => one.indent < space.length);
    const at = [...open.map((one) => one.key), key].join(".");
    if (rest && !rest.startsWith("#")) {
      if (!found.has(at)) found.set(at, scalar(rest));
    } else if (open.length < 8) open.push({ indent: space.length, key });
  }
  return found;
}

// The text of a YAML value on one line: in double quotes with JSON's escapes, as
// easybrandkit writes one, in single quotes, or plain up to a comment.
function scalar(value) {
  const double = /^"(?:[^"\\]|\\.)*"/.exec(value);
  if (double) {
    try {
      return JSON.parse(double[0]);
    } catch {
      return "";
    }
  }
  const single = /^'((?:[^']|'')*)'/.exec(value);
  if (single) return single[1].replace(/''/g, "'");
  return value.replace(/(?:^| )#.*$/, "").trim();
}

// ─── its colors ───────────────────────────────────────────────────────────

// The brand's colors, [{ hex, role }], from brand.json, else the palette of
// _brand.yml, and how many values there are none.
function colorsOf(json, yml) {
  const listed = own(json, "colors");
  const raw = Array.isArray(listed) && listed.length ? listed.map((one) => ({ value: textOf(own(one, "hex")), role: factOf(own(one, "role"), 40) })) : [...yml].filter(([key]) => /^color\.palette\.[^.]+$/.test(key)).map(([key, value]) => ({ value, role: key.slice("color.palette.".length).replace(/-\d+$/, "") }));
  const colors = [];
  let wrong = 0;
  for (const { value, role } of raw) {
    const hex = parse(value);
    if (!hex) wrong++;
    else if (colors.length < COLORS_MOST && !colors.some((one) => one.hex === hex && one.role === role)) colors.push({ hex, role });
  }
  return { colors, wrong };
}

// A color of _brand.yml: its own, or that of the palette it names.
function ymlColor(yml, name) {
  const value = yml.get(`color.${name}`);
  if (value === undefined) return null;
  return parse(value) || parse(yml.get(`color.palette.${value}`) || "");
}

// The color the slides are made with: the first in the order of what a page shows it
// on that is a color at all, no gray, near black or near white, and not as good as the page the
// slides stand on. The page's own ground and ink are none, whatever their hue. A band in a pale
// tint is a ground of a light page, so on one that was asked to be dark it is none either.
const ROLES = ["button", "link", "logo", "header", "heading", "footer", "surface"];
const rank = (role) => (ROLES.includes(role) ? ROLES.indexOf(role) : ROLES.length);
const BANDS = ["header", "footer", "surface"];
function chosen(colors, brand) {
  const { ground, ink } = turned(brand);
  const strong = colors.filter(({ hex, role }) => {
    const values = rgb(hex);
    const own = hex !== ground && hex !== ink && Math.max(...values) - Math.min(...values) >= 24;
    return own && !unused({ color: hex, ground }) && !(brand.theme === "dark" && BANDS.includes(role) && pale(hex));
  });
  return strong.length ? strong.reduce((best, one) => (rank(one.role) < rank(best.role) ? one : best)).hex : null;
}

// The ground and the ink of the slides. An ink given by hand has to read on its
// ground. Where the theme asked for is not that of the brand's page, it is one for the other page:
// that is the brand's ink, or black or white, and the look has nothing left to turn. An ink that
// reads on neither becomes that page itself.
function groundAndInk(given, json, yml, notes) {
  const page = parse(textOf(own(json, "background"))) || ymlColor(yml, "background");
  const ground = given.ground || page || WHITE;
  if ((json || yml.size) && !page && !given.ground) notes.push(note("brand", noGround(yml.size > 0)));
  if (given.ink) {
    const other = given.theme && !given.ground && (given.theme === "dark") !== isDark(ground);
    const asked = other && [ymlColor(yml, "foreground"), wordsOn(ground)].find((one) => one && contrast(given.ink, one) >= READS);
    // The brand's own page stays the one its logo is known to be seen on.
    if (asked) return { ground: asked, ink: given.ink, home: ground };
    if (other && contrast(given.ink, ground) >= READS) notes.push(note("brand", inkAsPage(given.ink, given.theme, ground)));
    const value = contrast(given.ink, ground);
    const on = given.ground ? "--ground" : page ? "the brand's ground" : "the white ground";
    if (value < READS) throw refusal(
      `--ink ${given.ink} on ${on} ${ground} reads at ${ratio(value)}, and words need ${READS}:1; give --ground too, or another ink`,
    );
    return { ground, ink: given.ink };
  }
  const ink = ymlColor(yml, "foreground");
  // The brand's ink was made for the brand's ground: on another, one by hand or the white
  // that is taken where nothing tells it, it gives way where it does not read there.
  return { ground, ink: ink && ((page && !given.ground) || contrast(ink, ground) >= READS) ? ink : wordsOn(ground) };
}

// What is said where a brand folder does not tell its page's ground. easybrandkit leaves
// a dark one out of _brand.yml where it does not know the ink on it, so a file that is
// silent is no sign of a white page.
const noGround = (yml) =>
  yml
    ? "_brand.yml does not tell the ground of the brand's page, so it is taken for white. Where the page is another color, give that as ground."
    : "brand.json alone does not tell the ground of the brand's page, so it is taken for white. Give the folder with its _brand.yml, or the ground itself as ground.";

// What is said where the ground by hand is not of the theme asked for: the theme counts, and the
// two colors change places.
const turnedGround = (ground, theme, ink) =>
  `The ground ${ground} is ${isDark(ground) ? "dark" : "light"} and the theme is ${theme}, so that is the color of the words, `
    + `and the page is ${ink}. Give the ground without "theme" to have the page in ${ground}.`;

// The same of an ink by hand that is itself of the theme asked for.
const inkAsPage = (ink, theme, words) =>
  `The ink ${ink} cannot be read on a ${theme} page, so it is the color of the page itself, and the words are ${words}.`;

// What is said where a ground given for a change is not of the theme its carousel was asked for
// (call.js merged()).
const themeGone = (theme, ground) =>
  `The earlier carousel was asked to be ${theme}; the ground ${ground} given now takes the place of that.`;

// ─── its logo ─────────────────────────────────────────────────────────────

// "svg" or "png" by a file's first bytes, which are all a logo can be, or "".
const logoKind = (bytes) => ["svg", "png"].find((type) => type === kindOf(bytes)) || "";
const pixels = (value) => (Number.isFinite(value) && value > 0 && value < 1e6 ? value : null);

// A name brand.json may give for a file beside it: of the folder itself, not hidden,
// one a disk takes, and none of the kit's own two.
const HIDES = new RegExp(`[\\u0000-\\u001f\\u007f-\\u009f\\\\/:${UNSHOWN}]`, "u");
const plainName = (name) => textOf(name) !== "" && !name.startsWith(".") && !HIDES.test(name) && Buffer.byteLength(name) <= NAME_MOST && !["brand.json", "_brand.yml"].includes(name.toLowerCase());

// The logos a brand folder names, [{ file, svg, ground, color, width, height }]. Of a
// page's marks those of its header and footer are the brand's own, where it has any: one
// in the middle of a page can be a product's or a customer's. One that was only seen
// over a photo is left out, as its .svg was drawn for that photo and its .png has a
// part of it.
function logosNamed(json, yml) {
  const listed = own(json, "logos");
  if (!Array.isArray(listed)) {
    return [...yml].filter(([key, value]) => /^logo\.images\.[^.]+(?:\.path)?$/.test(key) && value).slice(0, LOGOS_MOST).map(([, value]) => (/\.svg$/i.test(value) ? { svg: value, file: "" } : { svg: "", file: value })).map((one) => ({ ...one, ground: null, color: null, width: null, height: null }));
  }
  const all = listed.filter((one) => object(one) && own(one, "onPicture") !== true);
  const marks = all.filter((one) => ["header", "footer"].includes(own(one, "where")));
  return (marks.length ? marks : all).slice(0, LOGOS_MOST).map((one) => ({
    file: textOf(own(one, "file")), svg: textOf(own(one, "svg")), ground: parse(textOf(own(one, "background"))),
    color: parse(textOf(own(one, "color"))), width: pixels(own(one, "width")), height: pixels(own(one, "height")),
  }));
}

// The brand's logo files, read and told by their first bytes, each under its own name
// in source/brand/, where brand.json finds it again. { files, keep }, and notes of
// those that are named and cannot be had.
function brandLogos(dir, json, yml, notes) {
  const read = new Map();
  const gone = new Set();
  let odd = 0;
  const open = (name) => {
    if (!name) return null;
    if (!plainName(name)) {
      odd++;
      return null;
    }
    if (!read.has(name)) {
      let got = null;
      try {
        const bytes = readBytes(path.join(dir, name), LOGO_MOST[/\.svg$/i.test(name) ? "svg" : "png"], "a logo");
        const type = logoKind(bytes);
        if (type) got = { file: `source/brand/${name}`, named: name, type, mime: KINDS[type].mime, bytes };
      } catch (err) {
        if (!err.faults) throw err;
      }
      if (!got) gone.add(name);
      read.set(name, got);
    }
    return read.get(name);
  };
  const files = [];
  for (const { file, svg, ground, color, width, height } of logosNamed(json, yml)) {
    const [drawing, picture] = [open(svg), open(file)];
    const one = drawing || picture;
    if (!one || files.some((other) => other.file === one.file)) continue;
    const instead = drawing && picture && picture.type === "png" && drawing.type === "svg" ? {
      file: picture.file, type: "png", mime: picture.mime, bytes: picture.bytes, ground,
    } : null;
    files.push({ ...one, ground, color, width, height, instead });
  }
  if (gone.size) notes.push(
    note(
      "brand",
      `The brand folder names ${gone.size === 1 ? "a logo file" : "logo files"} that ${gone.size === 1 ? "is" : "are"} not there or no SVG or PNG: ${list([...gone].slice(0, 4).map(shown))}. ${files.length ? "The slides have the others." : "The slides have no logo; give one as logo."}`,
    ),
  );
  if (odd) notes.push(
    note(
      "brand",
      `The brand folder names ${odd === 1 ? "a logo file" : `${odd} logo files`} outside itself, and a run takes only files that lie beside brand.json.`,
    ),
  );
  return { files, keep: [...read.values()].filter(Boolean).map(({ file, bytes }) => ({ file, bytes })) };
}

// A logo given by hand. It stands on whatever ground the look finds for it.
function givenLogo(file) {
  const bytes = readBytes(file, LOGO_MOST.png, "a logo");
  const type = logoKind(bytes);
  if (!type) throw refusal(`${named(file)} is no logo the slides can have; give an SVG or a PNG file`);
  if (bytes.length > LOGO_MOST[type]) throw refusal(
    `${named(file)} holds ${sizeText(bytes.length)}, and an .svg may hold ${sizeText(LOGO_MOST.svg)}`,
  );
  return {
    file: `source/logo.${type}`, named: path.basename(file), type, mime: KINDS[type].mime, bytes, ground: null, color: null, width: null,
    height: null, instead: null,
  };
}

// ─── fonts of this computer ───────────────────────────────────────────────

// Families that stand for a font instead of naming one: the system's then.
const GENERIC = /^(?:system-ui|-apple-system|blinkmacsystemfont|ui-(?:sans-serif|serif|monospace|rounded)|sans-serif|serif|monospace|cursive|fantasy|math|emoji|fangsong)$/i;

// The fonts Chrome on Linux draws these with where they are not there, of the same
// widths, and no other family so: a name it has no font for is drawn in a serif.
const ALIKE = new Map([
  ["arial", ["Liberation Sans", "Arimo"]],
  ["helvetica", ["Liberation Sans", "Arimo"]],
  ["times new roman", ["Liberation Serif", "Tinos"]],
  ["times", ["Liberation Serif", "Tinos"]],
  ["courier new", ["Liberation Mono", "Cousine"]],
  ["courier", ["Liberation Mono", "Cousine"]],
]);

const ASKED = "easycarouselkitasked";
const CONFIG = "fontconfig.conf";
const xml = (text) => String(text).replace(
  /[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c],
);
const XML_TEXT = /^[\t\n\r\u{20}-\u{d7ff}\u{e000}-\u{fffd}\u{10000}-\u{10ffff}]*$/u;

// What asks fontconfig for a family without the family on a command line, which every
// user of the machine can read: a configuration that turns the kit's own name, ASKED,
// into it and then reads the one in force.
const askedConfig = (family, include) => [
  '<?xml version="1.0"?>', '<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">', "<fontconfig>", '  <match target="pattern">',
  `    <test name="family"><string>${ASKED}</string></test>`,
  `    <edit name="family" mode="assign" binding="strong"><string>${xml(family)}</string></edit>`, "  </match>",
  `  <include ignore_missing="no">${xml(include)}</include>`, "</fontconfig>", "",
].join("\n");

// The names of the font fontconfig gives for a family, or null where it cannot be
// asked: no fc-match, a name no XML file holds, a FONTCONFIG_FILE set to nothing, or a
// FONTCONFIG_SYSROOT, in which it would look for the kit's configuration too.
function fcMatch(family, folder) {
  const { FONTCONFIG_SYSROOT: root, FONTCONFIG_FILE: file } = process.env;
  if (!XML_TEXT.test(family) || (root !== undefined && root !== "/") || file === "" || !XML_TEXT.test(file || "")) return null;
  const program = findProgram("fc-match");
  if (!program) return null;
  fs.writeFileSync(path.join(folder, CONFIG), askedConfig(family, file || "fonts.conf"), { mode: 0o600 });
  const r = spawnSync(
    program, ["-f", "%{family}", ASKED],
    { cwd: folder, env: { ...wholePath(process.env), FONTCONFIG_FILE: `/proc/self/cwd/${CONFIG}` }, encoding: "utf8", timeout: 10_000 },
  );
  if (r.error || r.status !== 0 || !r.stdout) return null;
  return r.stdout.split(",").map((name) => name.replace(/\\(.)/g, "$1"));
}

// Which of the families named this computer has: a Map from each to the family to draw
// with, itself or one of the same widths, or null where it has none. Where nobody can
// say, as on macOS and Windows, which have no fontconfig, each is taken for one that is
// there; the drawing tells what the letters came from. Asked in a folder of the run's
// own, which goes at once.
function onComputer(families, { platform = process.platform, match = fcMatch } = {}) {
  const have = new Map(families.map((family) => [family, family]));
  if (platform !== "linux" || !families.length) return have;
  let made;
  try {
    made = makeTemp(path.resolve(os.tmpdir()), "easycarouselkit-ask-");
  } catch {
    return have;
  }
  const remove = (dir) => {
    try {
      removeFolder(dir, undefined, () => isOurs(dir));
    } catch {
      // Left to the sweep of chrome.js.
    }
    forgetTemp(dir);
  };
  const folder = trackFolder(made, remove);
  try {
    for (const family of families) {
      const first = match(family, folder);
      if (!first || first.some((name) => sameName(name, family))) continue;
      const alike = (ALIKE.get(family.toLowerCase()) || []).find((other) => (match(other, folder) || []).some((name) => sameName(name, other)));
      have.set(family, alike || null);
    }
  } finally {
    untrackFolder(folder);
    remove(folder);
  }
  return have;
}

// ─── which fonts ──────────────────────────────────────────────────────────

const upright = (faces) => (faces.some((face) => !face.italic) ? faces.filter((face) => !face.italic) : faces);
const has = (faces, weight) => faces.some((face) => face.weight[0] <= weight && weight <= face.weight[1]);

// The weight of the large words: bold where the family has it, else the lightest past
// 600 it has, else its heaviest, so that Chrome never makes a bold up.
function titleWeight(faces) {
  if (has(faces, TITLE)) return TITLE;
  const heavy = faces.map((face) => face.weight[0]).filter((weight) => weight >= 600);
  return heavy.length ? Math.min(...heavy) : Math.max(...faces.map((face) => face.weight[1]));
}

// The weights of the other words and of those among them that stand out: 450 and 650
// of a font of every weight, 500 or 400 and then bold of one with a file for each.
function bodyWeights(faces) {
  const any = faces.some((face) => face.weight[0] <= 400 && face.weight[1] >= 700);
  const near = (weight) => faces.flatMap((face) => face.weight).reduce((best, one) => (Math.abs(one - weight) < Math.abs(best - weight) ? one : best));
  const weight = any ? 450 : [500, 400].find((one) => has(faces, one)) || near(400);
  const strong = any ? 650 : [700, 600, 800, 900].find((one) => has(faces, one)) || Math.max(...faces.map((face) => face.weight[1]));
  return { weight, strong: Math.max(weight, strong) };
}

// easybrandkit's address of the site, as its host alone, for the call that brings the
// fonts: "" for one of this computer or of no form a site has.
function siteOf(json) {
  try {
    const { protocol, hostname } = new URL(textOf(own(json, "url")));
    return /^https?:$/.test(protocol) && /^(?=.{4,253}$)(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(hostname) && !/\.(?:local|localhost|internal|test|invalid)$/.test(hostname) ? hostname : "";
  } catch {
    return "";
  }
}

// The fonts of the slides, with the files of a font folder where one has them.
function fontsOf({ given, css, json, yml, licenses, whose, look }, notes) {
  const asked = [["heading", "headings"], ["body", "base"]].map(([role, key]) => familyOf(own(own(json, "fonts"), role)) || familyOf(
    yml.get(`typography.${key}`) || yml.get(`typography.${key}.family`),
  ));
  const names = (one, two) => [one || two, two || one];
  const none = (from, wanted) => ({ ...SYSTEM, from, wanted, faces: [], licenses: [], keep: [] });

  if (css) {
    toldOfFiles(css, notes);
    const inside = (name) => name && css.faces.find((face) => sameName(face.family, name));
    const first = given.font ? inside(given.font) : [css.roles.heading, css.roles.body, ...asked].map(inside).find(Boolean) || css.faces[0];
    const second = given.font ? first : [css.roles.body, asked[1]].map(inside).find(Boolean) || first;
    if (first) return withFiles(css, [first.family, second.family], licenses, notes);
    if (!given.font) notes.push(
      note(
        "font",
        `The font folder has no font file a page can have. ${css.roles.heading || asked[0] || css.roles.body || asked[1] ? "Its fonts are looked for on this computer." : "The slides use the system's font."}`,
      ),
    );
  }

  // By their names, of this computer.
  const roles = css ? names(css.roles.heading, css.roles.body) : [];
  const [one, two] = (given.font ? [given.font, given.font] : names(
    roles[0] || asked[0], roles[1] || asked[1],
  )).map((name) => (name && !GENERIC.test(name) ? name : ""));
  const wanted = [...new Set([one, two].filter(Boolean))];
  if (!wanted.length) return none("system", null);
  const have = look(wanted);
  const gone = wanted.filter((name) => !have.get(name));
  const instead = wanted.filter((name) => have.get(name) && have.get(name) !== name);
  const [title, body] = names(one && have.get(one), two && have.get(two));
  if (gone.length) {
    const site = given.font ? "" : siteOf(json);
    const uses = title ? `use ${title} for all words` : "use the system's font";
    notes.push(
      note(
        "font",
        `${given.font ? "The font" : gone.length === 1 ? `${whose} font` : `${whose} fonts`} ${list(gone)} ${gone.length === 1 ? "is" : "are"} ${css ? "neither in the font folder nor" : "not"} on this computer, so the slides ${uses}. easyfontkit brings the font files${site ? `: {"url": "${site}"}` : " of a site"}.`,
      ),
    );
  }
  if (instead.length) notes.push(
    note(
      "font",
      `${list(instead)} ${instead.length === 1 ? "is" : "are"} not on this computer, so the slides use ${list([...new Set(instead.map((name) => have.get(name)))])}, whose letters are as wide.`,
    ),
  );
  if (!title) return none("system", wanted[0]);
  return {
    title: { family: title, weight: TITLE }, body: { family: body, weight: 500, strong: 700 }, from: "computer",
    wanted: gone[0] || instead[0] || null, faces: [], licenses: [], keep: [],
  };
}

// What of a fonts.css cannot be had, one note for each reason.
function toldOfFiles(css, notes) {
  const say = (names, one, many, words) => names.length && notes.push(
    note(
      "font",
      `fonts.css names ${names.length === 1 ? one : `${grouped(names.length)} ${many}`}: ${shown(names[0])}${names.length > 1 ? " and others" : ""}. ${words}`,
    ),
  );
  say(css.missing, "a font file that is not there", "font files that are not there", "The slides do without.");
  say(
    css.outside, "a font file outside its own folder or through a link", "font files outside its own folder or through links",
    "A run takes only those that lie beside fonts.css, where easyfontkit saves them.",
  );
  say(css.broken, "a file that is no font", "files that are no fonts", "The slides do without.");
  if (css.unread) notes.push(
    note("font", "The fonts.json of the font folder cannot be read as one easyfontkit wrote, so no license of its fonts is told."),
  );
  if (css.odd) notes.push(
    note(
      "font",
      `fonts.css has ${css.odd === 1 ? "a family" : `${grouped(css.odd)} families`} by a name no font can have, and the slides do without.`,
    ),
  );
}

// The faces of the families used, all of them, each file once, with the weights their
// words get.
function withFiles(css, [heading, body], licenses, notes) {
  const used = css.faces.filter((face) => sameName(face.family, heading) || sameName(face.family, body));
  const taken = new Set(["fonts.css", "fonts.json"]);
  const copies = new Map();
  let size = 0;
  for (const face of used) {
    if (copies.has(face.path)) continue;
    const bytes = readFont(face.path);
    size += bytes.length;
    if (size > FONTS_MOST) throw refusal(
      `The font files of ${list([...new Set([heading, body])])} come to more than ${sizeText(FONTS_MOST)}; give a font folder with fewer weights`,
    );
    copies.set(face.path, { file: `source/fonts/${cleanName(face.name, { ending: face.ending, taken })}`, bytes });
  }
  const nameOf = (face) => (sameName(face.family, heading) ? heading : body);
  const faces = used.map((face) => ({
    family: nameOf(face), weight: [...new Set(face.weight)].join(" "), style: face.italic ? "italic" : "normal", stretch: face.stretch,
    range: face.range, mime: face.mime, format: face.format, ...copies.get(face.path),
  }));
  const of = (family) => upright(used.filter((face) => sameName(face.family, family)));
  const title = { family: heading, weight: titleWeight(of(heading)) };
  if (title.weight < 600) notes.push(
    note("font", `${heading} has no bold file in the font folder, so the large words have its weight ${title.weight}.`),
  );
  const factsOf = (family) => licenseOf(css.kit, family) || (licenses || []).find((one) => sameName(own(one, "family"), family));
  const known = [...new Set([heading, body])].map(factsOf).filter(Boolean);
  const keep = [
    ...copies.values(), { file: "source/fonts/fonts.css", bytes: Buffer.from(fontsCss(faces, { heading, body })) },
    // A family nothing is known of is in neither, so that no license is told of it.
    ...(known.length ? [{ file: "source/fonts/fonts.json", bytes: Buffer.from(fontsJson(known)) }] : []),
  ];
  return { title, body: { family: body, ...bodyWeights(of(body)) }, from: "fonts", wanted: null, faces, licenses: known, keep };
}

// ─── a new brand for an earlier carousel ──────────────────────────────────

// What went with the earlier brand, in one note, each by its name in a call with what it
// was, so that it can be given again. A logo's file is the copy in the earlier source/.
function toldOfGone(earlier, given, fonts, notes) {
  const value = (name) => (name === "logo" && earlier.call.logo !== "none" ? "the logo's file" : `${name} ${shown(earlier.call[name])}`);
  const gone = leftBehind(earlier.call, given).map(value);
  if (earlier.fonts && fonts === null) gone.push("the font folder");
  if (gone.length) notes.push(
    note("brand", `With the new brand, what was given for the earlier look went: ${list(gone)}. Give it again to keep it.`),
  );
}

// ─── all of it ────────────────────────────────────────────────────────────

// The brand of a run (contract 9): `brand` and `fonts` as given, `logo` a path, "none"
// or null for the brand's, `given` the values by hand, `earlier` a carousel that is
// changed. `look` stands in for this computer's fonts in the tests.
function readBrand({ brand = null, fonts = null, logo = null, given = {}, earlier = null }, { look = onComputer } = {}) {
  const notes = [];
  const keep = [];
  const from = brand !== null ? brand : earlier && earlier.brand;
  if (brand !== null && earlier) toldOfGone(earlier, given, fonts, notes);
  let json = null;
  let yml = new Map();
  let dir = "";
  if (from) {
    const files = filesOf(from);
    dir = files.dir;
    for (const name of files.names) {
      const bytes = readBytes(path.join(dir, name), TEXT_MOST, `a ${name}`, { again: true });
      keep.push({ file: `source/brand/${name}`, bytes });
    }
    if (files.names.includes("brand.json")) {
      json = readJson(path.join(dir, "brand.json"), TEXT_MOST, "a brand.json", { again: true });
      if (!object(json)) throw refusal(`${named(path.join(dir, "brand.json"))} holds no brand; give the folder easybrandkit made`);
    }
    if (files.names.includes("_brand.yml")) yml = yamlTexts(
      readText(path.join(dir, "_brand.yml"), TEXT_MOST, "a _brand.yml", { again: true }),
    );
  }
  const { ground, ink, home } = groundAndInk(given, json, yml, notes);
  const { colors, wrong } = colorsOf(json, yml);
  if (wrong) notes.push(
    note(
      "brand",
      `${wrong === 1 ? "One value" : `${grouped(wrong)} values`} among the brand's colors ${wrong === 1 ? "is" : "are"} no color like #1a6b45, and the slides do without.`,
    ),
  );
  // A dark ground by hand is the wish for a dark page too (look.js).
  const theme = given.theme || (given.ground && isDark(given.ground) ? "dark" : null);
  const before = earlier && !given.theme && given.ground ? earlier.call.theme : null;
  if (before && (before === "dark") !== isDark(given.ground)) notes.push(note("brand", themeGone(before, given.ground)));
  const turns = given.ground && theme && (theme === "dark") !== isDark(ground);
  if (turns) notes.push(note("brand", turnedGround(ground, theme, ink)));
  const color = given.color || chosen(colors, { ground, ink, theme });

  // A new brand leaves the old one's fonts behind.
  const old = brand === null && earlier ? earlier : null;
  const css = fonts !== null ? readFontsCss(fonts) : old && old.fonts ? readFontsCss(old.fonts) : null;
  const { keep: files, ...set } = fontsOf(
    { given, css, json, yml, licenses: fonts === null && old ? old.licenses : null, whose: "The brand's", look }, notes,
  );

  let marks = [];
  if (logo === null) {
    const found = brandLogos(dir, json, yml, notes);
    marks = found.files;
    keep.push(...found.keep);
  } else if (logo !== "none") {
    marks = [givenLogo(logo)];
    keep.push({ file: marks[0].file, bytes: marks[0].bytes });
  }
  return {
    name: factOf(own(json, "name"), 100) || factOf(yml.get("meta.name"), 100),
    ground,
    ink,
    ...(home ? { home } : {}),
    ...(given.ground && !turns ? { asked: true } : {}),
    color,
    colors: given.color ? [{ hex: given.color, role: "given" }, ...colors.filter((one) => one.hex !== given.color)] : colors,
    theme,
    ...(given.theme ? { themed: true } : {}),
    fonts: set,
    logo: marks.length ? { files: marks } : null,
    logoFile: logo !== null && logo !== "none" ? marks[0].file : null,
    notes,
    keep: [...keep, ...files],
  };
}

module.exports = { readBrand, yamlTexts, onComputer, askedConfig, siteOf, titleWeight, bodyWeights };
