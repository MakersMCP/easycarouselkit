#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const version = require("./lib/version");
const { OUTLINE_MOST, judged, merged, settled } = require("./lib/call");
const { Faults, fault, refusal, stopAt, asList } = require("./lib/faults");
const { spellingAt, paramsForm, takeParams, removedWords, cut, cutJson } = require("./lib/params");
const { withoutLogin } = require("./lib/files");
const { BOUNDS, tooLong, givenRefusal, startRefusal, diskRefusal, defaultRefusal, defaultName } = require("./lib/paths");
const { shown, terminal, toJson, grouped, count } = require("./lib/text");
const outlines = require("./lib/outline");

const USAGE = `Usage: easycarouselkit <outline> [options]
       easycarouselkit --carousel <dir> [options]
       easycarouselkit --params - | --params-once <file> | --params <file>

Lays words out as slides for a carousel post, or as one card, in the
product's own colors, fonts and logo: one PNG a slide, a PDF of all of them,
a sheet with their numbers and a report. The words are an outline in
Markdown, and stand on the slides as they are written: nothing is added and
nothing is cut. Words that do not fit or cannot be read are named, and then
nothing is written.

The outline is a file, or the text itself where it has a line break or begins
as a slide does. "# " begins a slide with its large line, and what stands
under it tells what kind it is: "- " an item, "> " a quote,
"![what it shows](file.png)" a picture, two "## " a comparison, a figure in
the large line a number. Another kind is written before the words, as in
"# text: 31 litres": cover, text, list, number, quote, picture, compare or
end. There can be 35 slides, and one alone is a card.

Options:
  --brand <dir>       an easybrandkit folder, or its brand.json or _brand.yml:
                      the colors, the fonts by name and the logo (default:
                      black and white in the system's font). A logo of it
                      without words, about as wide as high, has the brand's
                      name beside it on a cover, an end and a card, where
                      there is room and no --sign
  --fonts <dir>       an easyfontkit folder or its fonts.css: the font files
                      (default: the brand's font where this computer has it)
  --pictures <dir>    where the pictures named in the outline are, or a file
                      in that folder; can be given up to 40 times (default:
                      the folder of the outline's file, else the folder the
                      run starts in)
  --carousel <dir>    an earlier carousel, or its carousel.json: the same
                      call again with the options given here put over it. With
                      an outline too, its words are the new ones
  --for <places>      instagram, linkedin, tiktok, x, threads, facebook or
                      bluesky, several with commas: what each takes is
                      checked, and tiktok gets JPEGs too, as does a slide
                      whose PNG is too large for a place
  --shape <shape>     4:5, 1:1 or 9:16 (default: 4:5, and 9:16 for tiktok
                      alone)
  --theme <name>      light or dark (default: as the brand's own page, which
                      keeps its light fields where it is dark)
  --color <color>     the brand's color, like #1a6b45 or 1a6b45
  --ground <color>    what the words stand on; one that is not of the --theme
                      given becomes the color of the words
  --ink <color>       the words; an ink that cannot be read on the ground is
                      refused, or is the page itself where --theme asks for
                      another page than the brand's
  --logo <file>       an SVG or PNG file, or none: the brand's name stands in
                      its place, and nothing where there is a --sign. Words
                      in an SVG have to be outlines or have their font in the
                      file; else give a PNG. A logo given here has no name
                      beside it
  --font <family>     one font for all words, by its name in --fonts or on
                      this computer
  --sign <words>      a handle or an address for the foot of each slide, at
                      most 40 letters, or none
  --lang <tag>        the language of the words, like en, de or zh-Hant
                      (default: told from the words where they leave no doubt)
  --pdf <kind>        text, pictures or none (default: text, a PDF with real
                      words in it, and none for a card)
  --out <dir>         the folder to write, one that is not there yet or is
                      empty (default: ./easycarouselkit-<the first words>,
                      with -2 and on where that is there)
  --json              print one JSON object instead of a summary
  -h, --help          show this help
  -v, --version       show the version

A run writes 01.png and on, carousel.pdf, jpg/01.jpg and on where a place
needs them, sheet.jpg, CAROUSEL.md, carousel.json and source/, which holds
what a change needs. It never writes into a folder that holds anything, so no
carousel is ever replaced: a change goes into a folder of its own.

The options can come as one JSON object instead, alone on the command line:
--params - reads it from stdin, --params-once <file> reads it from a file and
removes the file once it takes them, before any other work, leaving a file it
refuses as it was, and --params <file> reads it and keeps the file. Such a file
is read only as a regular file, not a link, owned by the user who runs
easycarouselkit, which is not checked on Windows. Its members are outline and
each option by its flag's name without the two dashes, as {"outline": "# Find
the leak\\n\\n# 31 litres\\nis what a tap loses in a day", "brand":
"easybrandkit-acme", "for": ["linkedin"]}: for and pictures take a text or a
list, json true or false, all others a text. On the command line -- ends the
options: the word after it is the outline.

Exit codes: 0 done, 2 a call or words to be put right, 1 a failure. Needs
Node 22 or newer and Chrome 133 or newer, or a Chromium, Edge or Brave of the
same age. Set CHROME_PATH to pick one, as a whole path or a name on PATH.
Nothing leaves your computer, and nothing is loaded from an address.`;

// Each option by its flag's name without the two dashes, as the parameters name it
// too. The outline is the one word of the command line that is no option.
const VALUED_NAMES = [
  "brand", "fonts", "pictures", "carousel", "for", "shape", "theme", "color", "ground", "ink", "logo", "font", "sign", "lang", "pdf", "out",
];
const VALUED = new Set(VALUED_NAMES.map((name) => `--${name}`));
// The options that name a file or a folder, each with its bound (lib/paths.js).
const PATHS = new Map([
  ["brand", BOUNDS.brand], ["fonts", BOUNDS.fonts], ["pictures", BOUNDS.pictures], ["carousel", BOUNDS.carousel], ["logo", BOUNDS.file],
  ["out", BOUNDS.out],
]);
const PICTURES = 40;

// The outline is the text itself where it holds a line break or begins as a line of
// a slide does; else it is a file's name. "2.0-launch.md" and "#12-notes.md" are
// names, as no space follows their sign.
const BEGINS = /^\ufeff?(?:##? |> |[-*+•] |!\[|\d{1,2}[.)] )/;
const isText = (value) => /[\n\r\u2028\u2029]/.test(value) || BEGINS.test(value);

// The two readers of options, the command line's words (readArgv) and the
// parameters' JSON object (readObject), fill one record: the raw values by option
// name, and the outlines given. build() checks that record and makes the call from
// it, so each value meets the same checks and the same words.
const record = (from) => ({ from, raw: new Map(), outlines: [], json: false, help: false, version: false });

function readArgv(argv) {
  const r = record("argv");
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      r.outlines.push(...argv.slice(i + 1));
      break;
    }
    const eq = arg.indexOf("=");
    const name = arg.startsWith("--") && eq > 0 ? arg.slice(0, eq) : arg;
    if (arg === "-h" || arg === "--help") r.help = true;
    else if (arg === "-v" || arg === "--version") r.version = true;
    else if (arg === "--json") r.json = true;
    else if (VALUED.has(name)) {
      const value = name !== arg ? arg.slice(eq + 1) : argv[++i];
      if (value === undefined || value === "" || (name === arg && /^--[a-z]/.test(value))) throw new Error(`${name} needs a value`);
      // Several folders of pictures, as a comma can stand in a folder's name.
      if (name === "--pictures") r.raw.set("pictures", [...(r.raw.get("pictures") || []), value]);
      else r.raw.set(name.slice(2), value);
    } else if (arg.startsWith("-") && arg.length > 1 && !isText(arg)) throw new Error(`Unknown option: ${cut(eq > 0 ? arg.slice(0, eq) : arg)}`);
    else r.outlines.push(arg);
  }
  return r;
}

// What each member of the parameters takes. A Map, so __proto__, constructor and
// toString are no members (kit lessons 3.5).
const LISTS = new Set(["for", "pictures"]);
const MEMBERS = new Map([
  ["outline", "text"], ...VALUED_NAMES.map((name) => [name, LISTS.has(name) ? "list" : "text"]), ["json", "switch"],
]);
const KNOWN = `the parameters are ${[...MEMBERS.keys()].join(", ")}`;
const TAKES = { text: "a text", list: "a text or a list of texts", switch: "true or false" };

function readObject(object) {
  const r = record("params");
  for (const [name, value] of Object.entries(object)) {
    if (name === "help" || name === "version") throw new Error(
      `--${name} is not an option of the parameters; see easycarouselkit --${name}`,
    );
    const kind = MEMBERS.get(name);
    if (!kind) throw new Error(
      name.startsWith("-") ? `Unknown option: ${cut(name)}; the parameters name each option by its flag without the two dashes` : `Unknown option: --${cut(name)}; ${KNOWN}`,
    );
    const label = name === "outline" ? name : `--${name}`;
    const texts = typeof value === "string" ? [value] : kind === "list" && Array.isArray(value) && value.length && value.every((each) => typeof each === "string") ? value : null;
    if (kind === "switch" ? typeof value !== "boolean" : !texts) throw new Error(
      `${label} takes ${TAKES[kind]}, not ${cutJson(value, 60)}`,
    );
    if (kind === "switch") {
      r.json = value;
      continue;
    }
    if (texts.includes("")) throw new Error(`${label} needs a value`);
    // A NUL ends a name for the system and is in no option's value.
    if (texts.some((each) => each.includes("\0"))) throw new Error(
      `${label} holds a NUL character, which no file's name and no words hold`,
    );
    if (name === "outline") r.outlines.push(value);
    else r.raw.set(name, kind === "list" ? [...texts] : value);
  }
  return r;
}

// The call from a record, or an error that says what is wrong with it. Nothing but
// the record is looked at: makersmcp and MakersMCP-Api ask this of a call before any
// job is made, from another folder than the job starts in. An outline given as text
// is read here, so all that its words alone can have wrong is told here too.
function build(r) {
  const example = r.from === "params" ? '{"outline": "slides.md", "brand": "easybrandkit-acme"}' : "easycarouselkit slides.md --brand easybrandkit-acme";
  const raw = (name) => r.raw.get(name);
  for (const [name, bound] of PATHS) {
    for (const value of [raw(name)].flat()) {
      const why = value === undefined ? "" : tooLong(`--${name}`, value, bound);
      if (why) throw new Error(why);
    }
  }
  const call = {
    help: r.help, version: r.version, json: r.json, outline: null, brand: null, fonts: null, pictures: null, carousel: null, out: null,
    given: judged(raw),
  };
  if (call.help || call.version) return call;
  if (r.outlines.length > 1) throw new Error(
    `Give one outline, and ${r.outlines.length} were given: ${r.outlines.slice(0, 3).map((each) => shown(cut(withoutLogin(each), 40))).join(", ")}; put all slides into one file, or quote a text`,
  );
  if (!r.outlines.length && raw("carousel") === undefined) throw new Error(
    `Give the outline, a file or the text itself, or --carousel with an earlier carousel, for example: ${example}`,
  );
  if (r.outlines.length) {
    const [value] = r.outlines;
    // Counted first, so that no pattern reads a text of 60 MB.
    const size = Buffer.byteLength(value);
    if (size > OUTLINE_MOST) throw new Error(`The outline holds ${grouped(size)} bytes, and ${grouped(OUTLINE_MOST)} are the most`);
    const why = isText(value) ? "" : tooLong("The outline", value, BOUNDS.file);
    if (why) throw new Error(why);
    call.outline = isText(value) ? { text: value } : { file: value };
  }
  for (const name of ["brand", "fonts", "carousel", "out"]) if (raw(name) !== undefined) call[name] = raw(name);
  if (raw("pictures") !== undefined) {
    call.pictures = [raw("pictures")].flat();
    if (call.pictures.length > PICTURES) throw new Error(
      `--pictures takes at most ${PICTURES} places, and was given ${call.pictures.length}`,
    );
  }
  const why = givenRefusal(call);
  if (why) throw new Error(why);
  if (call.outline && call.outline.text !== undefined) stopAt(wordsOnly(call));
  return call;
}

// The faults of an outline given as text.
const wordsOnly = (call) => outlines.read(call.outline.text, { lang: call.given.lang || null }).faults;

// The call once the folder the run starts in is there and each path has room as a
// whole path from there; else refused with it, and a --params-once file is left.
function startable(call) {
  const why = call.help || call.version ? "" : startRefusal(call);
  if (why) throw new Error(why);
  return call;
}

const parse = (argv) => build(readArgv(argv));

// ─── a run ────────────────────────────────────────────────────────────────

// The steps of a run, in the order of the design's section 4. Each part of the work
// is another file's, asked for as it is needed, so that loading this one starts and
// opens nothing.

// The folder first, before any work, where one was given.
function whereTo(call) {
  const folder = require("./lib/folder");
  const files = [
    call.outline && call.outline.file, call.brand, call.fonts, ...(call.pictures || []), call.carousel,
    call.given.logo === "none" ? null : call.given.logo,
  ].filter(Boolean);
  return { files, plan: call.out === null ? null : folder.choose(call.out, files) };
}

// The words of the outline: the text of the call, the file's, or the earlier
// carousel's.
function textOf(call, earlier) {
  if (!call.outline) return earlier.outline;
  if (call.outline.text !== undefined) return call.outline.text;
  const { file } = call.outline;
  // Two mistakes look alike here: a wrong path, and words with no sign before them.
  if (!fs.existsSync(file)) throw refusal(`There is no file "${shown(cut(withoutLogin(file)))}". If these are the words, begin them with "# "`);
  return require("./lib/files").readText(file, OUTLINE_MOST, "an outline");
}

// All a run is made of, read and judged: the earlier carousel, the outline, the
// brand with its fonts, and the pictures' files. Every fault of these is told in one
// answer, but those that leave nothing to read on with.
async function readAll(call) {
  const earlier = call.carousel === null ? null : await require("./lib/again").readCarousel(call.carousel);
  const given = earlier ? merged(earlier.call, call.given, { brand: call.brand !== null }) : call.given;
  const text = textOf(call, earlier);
  const outline = outlines.read(text, { lang: given.lang || null });
  const faults = [...outline.faults];
  const gather = async (step) => {
    try {
      return await step();
    } catch (err) {
      if (!err.faults) throw err;
      faults.push(...err.faults);
      return null;
    }
  };
  const brand = await gather(() => require("./lib/brand").readBrand(
    { brand: call.brand, fonts: call.fonts, logo: logoOf(call, given, earlier), given, earlier },
  ));
  const found = await gather(() => require("./lib/pictures").findPictures(outline.slides, { places: placesOf(call), earlier }));
  if (found) faults.push(...found.faults);
  stopAt(faults);
  const notes = [...outline.notes, ...brand.notes, ...found.notes];
  return {
    call, earlier, given, text, outline, brand, found, notes,
    set: { ...settled(given, outline.slides.length), lang: outline.lang, dir: outline.dir },
  };
}

// The logo's file as this run opens it, "none", or null for the brand's: one of the
// call, else the copy the earlier carousel has, which its `call` names from its own
// folder.
function logoOf(call, given, earlier) {
  if (call.given.logo !== undefined) return call.given.logo;
  return given.logo === undefined || given.logo === "none" ? given.logo || null : earlier.logo;
}

// Where the pictures are looked for: in the places given, else beside the outline's
// file, a folder nobody gave, which `beside` says. A text's own place, the folder the
// run starts in, comes after an earlier carousel's pictures, which `last` says.
function placesOf(call) {
  if (call.pictures) return { first: call.pictures, last: null };
  if (call.outline && call.outline.file !== undefined) return { first: [path.dirname(call.outline.file)], last: null, beside: true };
  return { first: [], last: call.outline ? "." : null };
}

// Pictures, slides, PDF and sheets, by one Chrome. What only Chrome can tell of the
// pictures and the words ends the run as the faults of the outline do. `log` says each
// step as it begins, as 35 slides with a photo each take minutes.
async function drawAll(run, work, log) {
  const { launch } = require("./lib/chrome");
  const { preparePictures } = require("./lib/pictures");
  const draw = require("./lib/draw");
  const { found, outline, set } = work;
  const browser = await launch();
  try {
    if (found.files.size) log(`Making ${count(found.files.size, "picture")} ready`);
    const prepared = await preparePictures(browser, work.found, work.brand, { set });
    const job = { run, ...work, pictures: prepared.pictures, logo: prepared.logo };
    log(`Drawing ${count(outline.slides.length, "slide")}`);
    const drawn = await draw.drawSlides(browser, job);
    stopAt([...prepared.faults, ...drawn.faults]);
    if (set.pdf !== "none") log("Making the PDF");
    const pdf = await draw.drawPdf(browser, job, drawn);
    const sheets = await draw.drawSheets(browser, job, drawn);
    return { ...work, prepared, drawn, pdf, sheets, chrome: browser.version, notes: [...work.notes, ...prepared.notes, ...drawn.notes] };
  } finally {
    await browser.close();
  }
}

// What a change needs, in source/, and the report. carousel.json is written last.
function writeAll(run, done) {
  const report = require("./lib/report");
  run.write("source/outline.md", done.text);
  for (const { file, bytes } of [...done.brand.keep, ...done.prepared.keep]) run.write(file, bytes);
  const facts = report.facts({ ...done, version, files: run.files() });
  run.write("CAROUSEL.md", report.carouselMarkdown(facts, done.told));
  run.write("carousel.json", `${toJson(facts, 2)}\n`);
  return facts;
}

async function make(call, log, piped) {
  const folder = require("./lib/folder");
  const { files, plan } = whereTo(call);
  const work = await readAll(call);
  const name = defaultName(work.outline.name);
  const noRoom = plan ? "" : defaultRefusal(name);
  if (noRoom) throw refusal(noRoom);
  await require("./lib/chrome").chromeReady();
  const run = folder.begin(plan || folder.byDefault(name, files));
  try {
    const done = await drawAll(run, work, log);
    done.told = {
      dir: run.given, next: call.out === null ? null : folder.nextFree(run.given), program: require("./lib/report").programOf(), piped,
    };
    const facts = writeAll(run, done);
    folder.finish(run);
    return call.json ? toJson({ ok: true, dir: run.given, ...facts }, 2) : terminal(require("./lib/report").summary(facts, done.told));
  } catch (err) {
    throw folder.fail(run, err);
  }
}

async function main() {
  // First, before any write: when a write to stdout or stderr fails, as when whatever
  // reads it went away (EPIPE), a terminal was closed (EIO) or the disk is full
  // (ENOSPC), the run goes on quietly to its end, its files in place, and ends with
  // its own exit code. Touching both streams also makes a pipe's descriptor not wait,
  // as writeAll() needs to give up on a reader that never reads (lib/params.js).
  for (const stream of [process.stdout, process.stderr]) stream.on("error", () => {});
  const argv = process.argv.slice(2);
  let call;
  let form = null;
  // Asked for JSON by --json before any --, or by json in the parameters.
  let json = (argv.includes("--") ? argv.slice(0, argv.indexOf("--")) : argv).includes("--json");
  // A run made with one of the parameters' spellings, which a program or an assistant
  // writes: its refusals come without the usage of the flags.
  const params = spellingAt(argv, VALUED) >= 0;

  // The one stop of a run, for what has to be put right (code 2) and for a failure
  // (code 1): on stdout as one line of JSON where it was asked for, and on stderr, the
  // faults of the words as a list there. What became of a --params-once file is said
  // with them: that it is gone by now, or, as `left` has it, that it was left as it was.
  // The process ends once all is written, as a reader that reads slowly gets all of it.
  const stop = (err, usage = "", left = "") => {
    const wrong = err instanceof Faults;
    const taken = form && form.taken ? form : null;
    if (json) process.stdout.write(`${toJson({ ok: false, error: removedWords(err.message, taken) })}\n`);
    // A line break in a name or a value is none of the list's own. Behind a list the file
    // has a line of its own, as it is no part of the last fault.
    const lines = wrong ? asList(err.faults) : [err.message];
    const removed = removedWords("", taken).replace(/^, and /, "");
    if (lines.length > 1 && removed) lines.push(`${removed}; write a new one for the next run.`);
    else if (lines.length > 1 && left) lines.push(`${left}: change the outline in it and run it again.`);
    else lines.push(left ? `${lines.pop()}, and ${left}` : removedWords(lines.pop(), taken));
    process.stderr.write(`easycarouselkit: ${lines.map((line) => terminal(shown(line))).join("\n")}\n${usage}`);
    process.exitCode = wrong ? 2 : 1;
  };

  try {
    // The parameters as one JSON object, read and taken before any other work: a
    // --params-once file goes once they are taken, before any file, folder or program is
    // looked at, and stays, as the refusal says, where the kit refuses them
    // (lib/params.js takeParams()).
    form = paramsForm(argv, VALUED);
    const take = (object) => {
      json = object.json === true;
      return startable(build(readObject(object)));
    };
    call = form ? await takeParams(form, take) : startable(parse(argv));
    if (form) form.taken = true;
  } catch (err) {
    // The usage follows a wrong flag, for the person who typed it, and not a call made
    // with the parameters nor faults of the words.
    if (!err.faults) return stop(new Faults([fault(err.message)]), params ? "" : `\n${USAGE}\n`);
    // takeParams() has said in the message that the file was left, where it was, and the
    // faults are listed without the message.
    const left = form ? `${cut(form.value)} was left as it was` : "";
    return stop(err, "", err.message.endsWith(left) ? left : "");
  }
  if (call.help) return void process.stdout.write(`${USAGE}\n`);
  if (call.version) return void process.stdout.write(`${version}\n`);
  // The kit's own listeners for SIGINT, SIGTERM and SIGHUP come once the parameters are
  // taken, as takeParams() holds those signals across the removal of a --params-once
  // file.
  const folder = require("./lib/folder");
  folder.stopOnSignals({ json });
  const log = json ? () => {} : (words) => process.stderr.write(`${words}...\n`);
  try {
    const untaken = diskRefusal(call);
    if (untaken) throw refusal(untaken);
    process.stdout.write(`${await make(call, log, Boolean(form) && form.value === "-")}\n`);
  } catch (err) {
    // Ctrl-C stops the whole process group, and Chrome can end before this process
    // hears its own signal: a run that failed after it began gives that signal a moment
    // to come, and a stopped run has said so and ends by it.
    await new Promise((resolve) => setImmediate(resolve));
    if (folder.began()) await new Promise((resolve) => setTimeout(resolve, 200));
    if (!folder.stopped()) stop(err);
  }
}

// The process ends once main's last words are written, or 10 s after the reader last
// took any of them (lib/params.js endInTime()).
if (require.main === module) main().finally(() => require("./lib/params").endInTime());

module.exports = { parse, readArgv, readObject, build, isText, USAGE, VALUED_NAMES };
