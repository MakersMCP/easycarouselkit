"use strict";

// fonts.css, as easyfontkit writes it and as this kit writes one into source/fonts:
// each @font-face with its file, the family of each role, and what fonts.json beside
// it says of the licenses. Taken from easycaptionkit's lib/look.js. A fonts.css can
// come from anywhere, so nothing it names outside its own folder is opened, and what
// it names there is told by its first bytes (fontfile.js).

const fs = require("node:fs");
const path = require("node:path");
const { named, lookOrNull, readText, readJson } = require("./files");
const { refusal } = require("./faults");
const { fontKind } = require("./fontfile");
const { VALUES } = require("./call");
const { NO_FONTS } = require("./paths");
const { UNSHOWN } = require("./unseen");

// The most a fonts.css or a fonts.json holds.
const TEXT_MOST = 8 * 1048576;
// The most faces read of one. A family of Google's for Japanese, Chinese or Korean
// has some 120 for each weight.
const FACES_MOST = 2000;

const RANGE = /^U\+[0-9a-f?]{1,6}(?:-[0-9a-f]{1,6})?(?:\s*,\s*U\+[0-9a-f?]{1,6}(?:-[0-9a-f]{1,6})?)*$/i;
const STRETCH = /^\d{1,3}(?:\.\d{1,2})?%(?: \d{1,3}(?:\.\d{1,2})?%)?$/;

const object = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const own = (value, name) => (object(value) && Object.hasOwn(value, name) ? value[name] : undefined);
const textOf = (value) => (typeof value === "string" ? value : "");

// A fact of a kit's file as text on one line, not too long for one and with nothing
// that no screen shows. A maker comes from a font over several lines at times.
// "" for what is no text.
const HIDDEN = new RegExp(`[\\s\\u0000-\\u001f\\u007f-\\u009f${UNSHOWN}]+`, "gu");
function factOf(value, most = 300) {
  const one = textOf(value).slice(0, most * 4).replace(HIDDEN, " ").trim();
  return one.length > most ? `${one.slice(0, most - 1).trim()}…` : one;
}

// Two names of one family: the same but for case and the spaces around them.
const sameName = (a, b) => typeof a === "string" && typeof b === "string" && a.trim().toLowerCase() === b.trim().toLowerCase();

// A family's name as a page can have it, by the check a call's own `font` passes, or
// "" for one no font has.
function familyOf(name) {
  try {
    return VALUES.get("font")(textOf(name));
  } catch {
    return "";
  }
}

// ─── reading it ───────────────────────────────────────────────────────────

// fonts.css read as CSS reads it (CSS Syntax 3, as far as a fonts.css
// goes): its comments out, and its blocks, each with its declarations,
// split at a ; or a } that stands in no string, no url() and no comment;
// a string's escapes, an unquoted url's and a name's decoded, a hex escape
// with the white space after it. So a family written as "Brand; Sans" or
// Brand\\;Sans, and a file named in url("files/a(1).woff2") or
// url(files/a\\(1\\).woff2), are read as a browser reads them, where every ;
// ended a declaration and a url() held no bracket. One pass from the start
// to the end, so a file that never closes a string, a url() or a block is
// read once.

// The character a backslash escape gives, the backslash at `i - 1`:
// [character, index after the escape].
function cssEscape(text, i) {
  const hex = /^[0-9a-fA-F]{1,6}/.exec(text.slice(i, i + 6));
  if (hex) {
    let end = i + hex[0].length;
    if (text[end] === "\r" && text[end + 1] === "\n") end += 2;
    else if (/^[ \t\n\f\r]$/.test(text[end] || "")) end += 1;
    const cp = parseInt(hex[0], 16);
    return [cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ? "\u{fffd}" : String.fromCodePoint(cp), end];
  }
  if (i >= text.length) return ["", i];
  const c = String.fromCodePoint(text.codePointAt(i));
  return [c, i + c.length];
}

// The string that opens with the quote at `i`: [its text, escapes decoded,
// index after its closing quote]. A line break no backslash takes ends it,
// as it ends a string in CSS, and so does the end of the text.
function cssString(text, i) {
  const quote = text[i];
  let out = "";
  let at = i + 1;
  while (at < text.length) {
    const c = text[at];
    if (c === quote) return [out, at + 1];
    if (c === "\n") return [out, at];
    if (c === "\\") {
      if (text[at + 1] === "\n") at += 2;
      else {
        const [ch, next] = cssEscape(text, at + 1);
        out += ch;
        at = next;
      }
      continue;
    }
    out += c;
    at++;
  }
  return [out, at];
}

// The url() whose bracket opens before `i`: [the address, index after its
// closing bracket]: a string in it, or the text up to the bracket with
// its escapes decoded and the white space around it out.
function cssUrl(text, i) {
  let at = i;
  while (/^[ \t\n\f\r]$/.test(text[at] || "")) at++;
  if (text[at] === "\"" || text[at] === "\x27") {
    const [value, next] = cssString(text, at);
    at = next;
    while (at < text.length && text[at] !== ")") at++;
    return [value, Math.min(at + 1, text.length)];
  }
  let out = "";
  while (at < text.length && text[at] !== ")") {
    if (text[at] === "\\") {
      const [ch, next] = cssEscape(text, at + 1);
      out += ch;
      at = next;
    } else out += text[at++];
  }
  return [out.trim(), Math.min(at + 1, text.length)];
}

// The tokens of a value: each string, url() and name, decoded, and each
// comma, as { kind: "string" | "url" | "name" | ",", text }.
function cssTokens(value) {
  const tokens = [];
  let name = "";
  const endName = () => {
    if (name) tokens.push({ kind: "name", text: name });
    name = "";
  };
  for (let at = 0; at < value.length; ) {
    const c = value[at];
    if (c === "\"" || c === "\x27") {
      endName();
      const [text, next] = cssString(value, at);
      tokens.push({ kind: "string", text });
      at = next;
    } else if (/^url\(/i.test(value.slice(at, at + 4)) && !name) {
      const [text, next] = cssUrl(value, at + 4);
      tokens.push({ kind: "url", text });
      at = next;
    } else if (c === "\\") {
      const [ch, next] = cssEscape(value, at + 1);
      name += ch;
      at = next;
    } else if (c === ",") {
      endName();
      tokens.push({ kind: ",", text: "," });
      at++;
    } else if (/^[ \t\n\f\r]$/.test(c)) {
      endName();
      at++;
    } else {
      name += c;
      at++;
    }
  }
  endName();
  return tokens;
}

// A family as a value names it: a string, or names one after another,
// which CSS takes with a space between them. "" for anything else.
function cssFamily(tokens) {
  if (tokens.length === 1 && tokens[0].kind === "string") return tokens[0].text.trim();
  if (tokens.length && tokens.every((t) => t.kind === "name")) return tokens.map((t) => t.text).join(" ");
  return "";
}

// The blocks of a stylesheet, [{ prelude, declarations: Map }], the
// prelude what stands before the block's {, and each declaration's value
// by its name in lower case, the last of a name as CSS keeps it.
function cssBlocks(css) {
  const blocks = [];
  const open = [];
  let text = "";
  const declare = () => {
    const block = open[open.length - 1];
    const colon = text.indexOf(":");
    if (block && colon > 0) block.declarations.set(text.slice(0, colon).trim().toLowerCase(), text.slice(colon + 1).trim());
    text = "";
  };
  for (let at = 0; at < css.length; ) {
    const c = css[at];
    if (c === "/" && css[at + 1] === "*") {
      const close = css.indexOf("*/", at + 2);
      at = close < 0 ? css.length : close + 2;
    } else if (c === "\"" || c === "\x27") {
      const next = cssString(css, at)[1];
      text += css.slice(at, next);
      at = next;
    } else if (/^url\(/i.test(css.slice(at, at + 4)) && !/[\w-]/.test(css[at - 1] || "")) {
      const next = cssUrl(css, at + 4)[1];
      text += css.slice(at, next);
      at = next;
    } else if (c === "\\") {
      text += css.slice(at, at + 2);
      at += 2;
    } else if (c === "{") {
      open.push({ prelude: text.trim(), declarations: new Map() });
      text = "";
      at++;
    } else if (c === "}") {
      declare();
      if (open.length) blocks.push(open.pop());
      at++;
    } else if (c === ";") {
      declare();
      at++;
    } else {
      text += c;
      at++;
    }
  }
  return blocks;
}

function weightRange(value) {
  const text = String(value || "400").trim().toLowerCase();
  const named = { normal: 400, bold: 700, lighter: 300, bolder: 800 };
  const parts = text.split(/\s+/).map((p) => (Object.hasOwn(named, p) ? named[p] : Number(p))).filter((p) => p >= 1 && p <= 1000);
  if (!parts.length) return [400, 400];
  return [Math.min(...parts), Math.max(...parts)];
}

// A url() of fonts.css as a path: percent escapes decoded, or the text as it is when
// a % in it is no escape.
function urlPath(url) {
  const raw = url.replace(/^file:\/\//, "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

// A font file fonts.css names, as easyfontkit saves them: in the folder of fonts.css
// or under it, reached without a link. { file, name } with the whole path ("" when
// there is no such file) and the name from that folder, or null for any other path,
// which is left out without looking at it.
function inKit(dir, given) {
  const full = given.includes("\0") ? dir : path.resolve(dir, given);
  const rel = path.relative(dir, full);
  if (!rel || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
  const name = rel.split(path.sep).join("/");
  let at = dir;
  let stat = null;
  for (const part of rel.split(path.sep)) {
    at = path.join(at, part);
    try {
      stat = fs.lstatSync(at);
    } catch {
      // Not there, or a name longer than any there can be.
      return { file: "", name };
    }
    if (stat.isSymbolicLink()) return null;
  }
  return { file: stat.isFile() ? full : "", name };
}

// What a font folder holds, or a fonts.css by its own path:
//
//   dir       the whole path of the folder
//   faces     [{ family, path, name, weight: [100, 900], italic, stretch, range, mime,
//             format, ending }]: `path` whole, `name` from the folder
//   roles     { heading: "Geist", body: "Geist Mono" }, the family each role names
//             first, whether it has a file or not
//   missing, outside, broken   the names of font files that are not there, that lead
//             out of the folder, and that are no font files
//   odd       how many names of families no font can have
//   kit       what fonts.json holds, or null
//   unread    whether one is there that cannot be read as what easyfontkit writes
function readFontsCss(given) {
  const stat = lookOrNull("statSync", given);
  if (!stat) throw refusal(`There is no font folder ${named(given)}; give the folder easyfontkit made`);
  const file = stat.isDirectory() ? path.join(given, "fonts.css") : given;
  if (file !== given && !lookOrNull("lstatSync", file)) throw refusal(
    `${named(given)} holds no fonts.css; give the folder easyfontkit made, or its fonts.css`,
  );
  const blocks = cssBlocks(readText(file, TEXT_MOST, "a fonts.css"));
  const rules = blocks.filter((block) => /^@font-face$/i.test(block.prelude)).slice(0, FACES_MOST);
  if (file === given && !rules.length && path.basename(given) !== "fonts.css") throw refusal(NO_FONTS(given));
  const dir = path.dirname(path.resolve(file));
  const faces = [];
  const missing = new Set();
  const outside = new Set();
  const broken = new Set();
  let odd = 0;
  const kinds = new Map();
  // By its first bytes, each file once, as one that holds every weight has a rule for
  // each: a file that is none is told, and the others are taken.
  const kindOf = (at) => {
    if (!kinds.has(at)) {
      try {
        kinds.set(at, fontKind(at));
      } catch (err) {
        if (!err.faults) throw err;
        kinds.set(at, null);
      }
    }
    return kinds.get(at);
  };
  for (const block of rules) {
    const prop = (name) => block.declarations.get(name) || "";
    const raw = cssFamily(cssTokens(prop("font-family")));
    if (!raw) continue;
    const family = familyOf(raw);
    if (!family) {
      odd++;
      continue;
    }
    let face = null;
    let gone = null;
    for (const { text } of cssTokens(prop("src")).filter((t) => t.kind === "url" && t.text && !/^(?:https?:|data:|\/\/)/i.test(t.text))) {
      const at = inKit(dir, urlPath(text));
      if (!at) outside.add(factOf(text, 120));
      else if (!at.file) gone = gone || at.name;
      else if (!kindOf(at.file)) broken.add(at.name);
      else {
        face = { path: at.file, name: at.name, ...kindOf(at.file) };
        break;
      }
    }
    if (!face) {
      if (gone) missing.add(gone);
      continue;
    }
    // A range no browser takes is left out, as it would be there: the face then
    // covers every letter it has.
    const range = prop("unicode-range").trim();
    const stretch = prop("font-stretch").trim();
    faces.push({
      family,
      path: face.path,
      name: face.name,
      mime: face.mime,
      format: face.format,
      ending: face.ending,
      weight: weightRange(prop("font-weight")),
      italic: /italic|oblique/i.test(prop("font-style")),
      stretch: STRETCH.test(stretch) ? stretch : null,
      range: RANGE.test(range) ? range : null,
    });
  }
  const roles = {};
  for (const block of blocks) {
    for (const role of ["heading", "body"]) {
      if (roles[role] || !block.declarations.has(`--font-${role}`)) continue;
      const tokens = cssTokens(block.declarations.get(`--font-${role}`));
      const comma = tokens.findIndex((t) => t.kind === ",");
      const first = familyOf(cssFamily(comma < 0 ? tokens : tokens.slice(0, comma)));
      if (first) roles[role] = first;
    }
  }
  return { dir, faces, roles, missing: [...missing], outside: [...outside], broken: [...broken], odd, ...licensesBeside(dir) };
}

// fonts.json beside a fonts.css. One that is not there or cannot be read tells no
// license, and the fonts are drawn with all the same.
function licensesBeside(dir) {
  try {
    const kit = readJson(path.join(dir, "fonts.json"), TEXT_MOST, "a fonts.json");
    return object(kit) ? { kit, unread: false } : { kit: null, unread: true };
  } catch (err) {
    if (err.faults) return { kit: null, unread: err.code !== "ENOENT" };
    throw err;
  }
}

// What fonts.json says of a family's license, each fact a text, "" where it says none, or
// null where it does not know the family. Its copyright and its basis are not taken: they
// can quote the font file, and a bought one may name its buyer there, while CAROUSEL.md and
// carousel.json go to others with the slides.
function licenseOf(kit, family) {
  const families = own(kit, "families");
  const names = (entry) => [own(entry, "name"), ...(Array.isArray(own(entry, "cssNames")) ? own(entry, "cssNames") : [])];
  const entry = (Array.isArray(families) ? families : []).find((one) => names(one).some((name) => sameName(name, family)));
  if (!entry) return null;
  const license = own(entry, "license");
  const fact = (name) => factOf(own(license, name));
  const free = (Array.isArray(own(entry, "free")) ? own(entry, "free") : [])[0];
  return {
    family,
    status: fact("status") || "unknown",
    name: fact("name"),
    url: fact("url"),
    maker: fact("maker"),
    from: factOf(own(entry, "host")),
    free: factOf(own(free, "family")) ? {
      family: factOf(free.family), from: factOf(own(free, "from")), license: factOf(own(free, "license")),
    } : null,
  };
}

// ─── writing one ──────────────────────────────────────────────────────────

const quoted = (name) => `"${name.replace(/["\\]/g, "\\$&")}"`;

// A fonts.css for the faces of a carousel, their files beside it, so that source/
// holds a font folder this kit and easycaptionkit read as any other. `roles` is
// { heading, body }.
function fontsCss(faces, roles) {
  const rule = (face) => [
    "@font-face {", `  font-family: ${quoted(face.family)};`,
    `  src: url("${encodeURI(path.posix.basename(face.file))}") format("${face.format}");`, `  font-weight: ${face.weight};`,
    `  font-style: ${face.style};`, ...(face.stretch ? [`  font-stretch: ${face.stretch};`] : []),
    ...(face.range ? [`  unicode-range: ${face.range};`] : []), "}",
  ].join("\n");
  return [
    "/* The fonts of this carousel, written by easycarouselkit for a change of it. */", ...faces.map(rule),
    `:root {\n  --font-heading: ${quoted(roles.heading)};\n  --font-body: ${quoted(roles.body)};\n}`, "",
  ].join("\n\n");
}

// The licenses beside it, as fonts.json has them.
const fontsJson = (licenses) => `${JSON.stringify({ generator: "easycarouselkit", families: licenses.map(({ family, from, free, ...license }) => ({ name: family, host: from, license, free: free ? [free] : [] })) }, null, 2)}\n`;

module.exports = { readFontsCss, licenseOf, fontsCss, fontsJson, sameName, familyOf, factOf, object, own, textOf };
