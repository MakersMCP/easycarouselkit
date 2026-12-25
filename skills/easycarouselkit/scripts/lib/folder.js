"use strict";

// The folder a run writes. It is one that is not there yet or an empty one, in which
// what a computer puts into a folder by itself does not count (BY_COMPUTER), so no
// carousel is ever replaced and a change never writes into the one it reads: a
// folder that holds anything is refused before any work, and the refusal names the
// next free one beside it.
//
// All a run makes goes into a hidden folder in it first, `.easycarouselkit-work`,
// which nobody else may write in, and moves out of it once everything is there,
// carousel.json last. The folder's one name is also the lock: of two runs
// into one folder the second finds it there. A run that fails or is stopped takes
// away what it made, the folders too, and what a killed run left goes with the
// next run into the folder. Each folder is held by what it is and not by its name
// (running.js), after easycaptionkit's caption.js.

const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ofFile, homeOf, forgetGiven } = require("./given");
const { stillGiven, digest, named } = require("./files");
const { refusal } = require("./faults");
const { holdWay } = require("./links");
const { WORK_NAME, NAME_MOST } = require("./paths");
const { why } = require("./params");
const {
  stopAll, inside, isFolder, hold, letGo, lostOn, lostWords, wayTo, byNames, makeFolderIn, makeOwnFolder, writeFileIn, readFileIn, rename,
  removeHeld,
} = require("./running");
const { terminal, toJson, shown } = require("./text");

// The folders a carousel has in it, those inside another after it. A run makes one
// as its first file goes in, and nothing else ever makes a folder there.
const FOLDERS = ["jpg", "source", "source/brand", "source/fonts", "source/pictures"];
const LAST = "carousel.json";

// ─── which folder ─────────────────────────────────────────────────────────

// The name itself and no link followed, or null; below a file nothing is there.
function lookAt(at) {
  try {
    return fs.lstatSync(at, { throwIfNoEntry: false }) || null;
  } catch (err) {
    if (err.code === "ENOTDIR") return null;
    throw err;
  }
}
const exists = (at) => lookAt(at) !== null;

// The next free folder beside `given`, named as `given` names it: slides-2 for
// slides, and slides-3 for slides-2 where that is one of a row that slides begins,
// so that ios-18 gets ios-18-2. A name for the folder a run works in, as ".", is
// none to put a number behind, so one inside it is named.
function nextFree(given) {
  const last = path.basename(given);
  if (["", ".", ".."].includes(last)) {
    const inner = path.join(given, "easycarouselkit-slides");
    return exists(path.resolve(inner)) ? nextFree(inner) : inner;
  }
  const row = /^(.+)-(\d{1,3})$/.exec(last);
  const at = (name) => path.join(path.dirname(given), name);
  const [stem, from] = row && Number(row[2]) >= 2 && exists(path.resolve(at(row[1]))) ? [row[1], Number(row[2]) + 1] : [last, 2];
  // A name as long as a disk takes has no room for a number.
  let short = stem;
  while (Buffer.byteLength(short) > NAME_MOST - "-999".length) short = Array.from(short).slice(0, -1).join("");
  for (let n = from; ; n++) if (!exists(path.resolve(at(`${short}-${n}`)))) return at(`${short}-${n}`);
}

const insteadOf = (given) => `give a folder that is not there yet, such as ${named(nextFree(given))}`;

const wayOut = (given, files) => holdWay(given, { kit: "easycarouselkit", files, shown: named, homeOf });
function sure(plan, made = true) {
  const words = plan.way.wrong({ made });
  if (words) throw refusal(`Cannot write to ${named(plan.given)}: ${words}`);
}

// Whether the folder `given`, or the one it would be made in, can be written in, as
// far as a look tells it before any work.
function mayWrite(plan) {
  const cannot = (words) => refusal(`Cannot write to ${named(plan.given)}: ${words}`);
  let at = plan.dir;
  while (!fs.existsSync(at)) {
    const link = lookAt(at);
    if (link && link.isSymbolicLink()) throw cannot(`${named(at)} is a link to ${named(fs.readlinkSync(at))}, which is not there`);
    if (path.dirname(at) === at) throw cannot("the drive or share is not there");
    at = path.dirname(at);
  }
  try {
    if (!fs.statSync(at).isDirectory()) throw cannot(at === plan.dir ? "it is a file" : `${named(at)} is a file, not a folder`);
    fs.accessSync(at, fs.constants.W_OK);
  } catch (err) {
    throw err.faults ? err : cannot(why(err));
  }
}

// The files macOS and Windows put into a folder somebody looked at, in small letters.
// No person put them there, so a folder with nothing else in it is empty. They stay
// where they are, beside a run's own files.
const BY_COMPUTER = new Set([".ds_store", "thumbs.db", "desktop.ini"]);
const byComputer = (entry) => entry.isFile() && BY_COMPUTER.has(entry.name.toLowerCase());

// The names a folder holds, but that of a run's hidden folder and those files.
function others(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.filter((entry) => entry.name !== WORK_NAME && !byComputer(entry)).map((entry) => entry.name);
}

const full = (plan, names) => refusal(
  `${named(plan.given)} holds ${named(names.includes(LAST) ? LAST : names[0])} already, and a run replaces nothing: ${insteadOf(plan.given)}`,
);
const busy = (plan) => refusal(
  `Another easycarouselkit run is writing to ${named(plan.given)}: wait for it to end, or ${insteadOf(plan.given)}`,
);

// Judges the folder `--out` names, before any work: { dir, given, way, named: true },
// for begin(). Every way it cannot be used is a refusal of the call. `files` are the
// paths of the files and folders the run was given, by which links.js tells a link
// that leads out of them.
function choose(given, files = []) {
  const plan = { dir: path.resolve(given), given, way: wayOut(given, files), files, named: true };
  sure(plan, false);
  mayWrite(plan);
  if (fs.existsSync(plan.dir)) look(plan);
  return plan;
}

// The folder a run makes where none is given: `name`, or the first of -2 and on
// that is not there. It is only taken as begin() makes it, as another run can come
// first.
function byDefault(name, files = []) {
  const given = exists(path.resolve(name)) ? nextFree(name) : name;
  const plan = { dir: path.resolve(given), given, way: wayOut(given, files), files, named: false, name };
  sure(plan, false);
  mayWrite(plan);
  return plan;
}

// ─── the hidden folder ────────────────────────────────────────────────────

const inWork = (hidden) => ["new", ...FOLDERS.map((name) => path.join("new", ...name.split("/")))].map((name) => path.join(hidden, name));
const markOf = (hidden) => path.join(hidden, "owner.json");
// Deepest first, as a folder goes once what is in it is gone.
const removeWork = (hidden) => removeHeld(hidden, inWork(hidden).reverse(), markOf(hidden));
const DAY = 24 * 3600 * 1000;
// How long a hidden folder without its mark may be one that a run just made.
const FRESH = 5000;

// What a hidden folder's owner.json holds, or null: read only as a file of its own
// of the few bytes a run writes there. A folder that came from someone else can
// hold a link or a named pipe by that name.
const MOST_OWNER = 4096;
function ownerOf(hidden) {
  const read = (fd, stat) => {
    if (stat.size > MOST_OWNER) return null;
    const bytes = Buffer.alloc(MOST_OWNER);
    return JSON.parse(bytes.toString("utf8", 0, fs.readSync(fd, bytes, 0, bytes.length, 0)));
  };
  try {
    const owner = ofFile(markOf(hidden), read, { follow: false });
    return Number.isInteger(owner.pid) && typeof owner.host === "string" && typeof owner.started === "string" ? owner : null;
  } catch {
    return null;
  }
}

// Whether a process has ended and only its number is left, as nobody took it
// up: the first process of many a container never does, so a run killed there
// answered for good, and its folder counted as live for a day.
function onlyNumber(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "latin1");
    return "ZX".includes(stat[stat.lastIndexOf(")") + 2]);
  } catch {
    return false;
  }
}

// Whether the run that owns a hidden folder is still going: its process is alive on
// this computer. A run on another one, or in another container, cannot be asked, so
// its folder counts as live for a day.
function isLive(owner) {
  if (!(Date.now() - Date.parse(owner.started) < DAY)) return false;
  if (owner.host !== os.hostname()) return true;
  try {
    process.kill(owner.pid, 0);
    return !onlyNumber(owner.pid);
  } catch (err) {
    return err.code === "EPERM";
  }
}

// What stands at the hidden folder's name: "none", "live", "dead", or "strange" for
// what no run made: a file, a link, or a folder with something in it and no mark.
// `held` is one asked about by the descriptor it is held by, which is a link itself.
function stateOf(hidden, { held = false } = {}) {
  const stat = held ? fs.statSync(hidden) : lookAt(hidden);
  if (!stat) return "none";
  if (!stat.isDirectory()) return "strange";
  const owner = ownerOf(hidden);
  if (owner) return isLive(owner) ? "live" : "dead";
  try {
    if (fs.readdirSync(hidden).length) return "strange";
  } catch {
    // Another user's, shut to this one, as a run going on has it.
    return Date.now() - stat.mtimeMs < DAY ? "live" : "strange";
  }
  return Date.now() - stat.mtimeMs < FRESH ? "live" : "dead";
}

// Refuses a folder that holds anything, or in which another run is working.
function look(plan) {
  let names;
  try {
    names = others(plan.dir);
  } catch (err) {
    throw refusal(`Cannot write to ${named(plan.given)}: ${why(err)}`);
  }
  const state = stateOf(path.join(plan.dir, WORK_NAME));
  if (state === "live") throw busy(plan);
  if (state === "strange") names.push(WORK_NAME);
  if (names.length) throw full(plan, names);
  return state;
}

// Removes what a killed run left. The hidden folder is held as it is looked at once
// more, so that none a run just made in its place goes.
function clear(plan) {
  const hidden = path.join(plan.dir, WORK_NAME);
  const folders = [hidden];
  hold(hidden);
  try {
    if (stateOf(inside(hidden), { held: true }) !== "dead") throw busy(plan);
    for (const folder of inWork(hidden)) {
      if (!isFolder(folder)) continue;
      hold(folder);
      folders.push(folder);
    }
    removeWork(hidden);
    // What no run made in it stays, and the folder with it.
    if (lookAt(hidden)) throw new Error(`it holds ${fs.readdirSync(hidden).map(named)[0]}`);
  } catch (err) {
    throw err.faults ? err : refusal(
      `Cannot write to ${named(plan.given)}: a killed run left ${WORK_NAME} there, and it could not be removed (${byNames(why(err))}); remove it, or ${insteadOf(plan.given)}`,
    );
  } finally {
    folders.forEach(letGo);
  }
}

// ─── a run ────────────────────────────────────────────────────────────────

// The runs of this process that began and have not ended, how the last one that
// began is named, and whether a signal has stopped them.
const going = new Set();
const last = { given: null, done: false };
let stopping = false;
let asJson = false;

// Makes the folder of a plan where it is not there. The first folder missing is
// made by a plain mkdir, as a recursive one goes round without end in a place that
// answers ENOENT for every new folder, such as /proc (kit lessons 3.32). Returns the
// first folder made, or null; for a folder of the kit's own naming null means that
// another run came first.
function makeFolders(plan) {
  const missing = [];
  for (let at = plan.dir; !fs.existsSync(at) && path.dirname(at) !== at; at = path.dirname(at)) missing.unshift(at);
  let made = null;
  for (const at of missing) {
    try {
      fs.mkdirSync(at);
      made = made || at;
    } catch (err) {
      if (err.code === "EEXIST") continue;
      if (made) removeMade({ ...plan, made });
      throw err;
    }
  }
  return made;
}

// The folders a run made go, deepest first, as long as they are empty: what is in
// them otherwise is not this run's.
function removeMade({ dir, made, way }) {
  for (let at = dir; !way.wrong({ made: false }); at = path.dirname(at)) {
    try {
      fs.rmdirSync(at);
    } catch (err) {
      if (err.code !== "ENOENT") return;
    }
    if (at === made || path.dirname(at) === at) return;
  }
}

// Begins a run in the folder choose() or byDefault() gave: the folder is made where
// it is not there, and the hidden one in it. The run it returns is what all of its
// files go through:
//
//   dir, given    the folder as a whole path, and as the user or the kit named it
//   write(name, bytes)   writes a file, as "01.png" or "source/fonts/inter.woff2",
//                 and returns { file, bytes, sha256 }
//   open(name)    the same for a file that comes in pieces: { write(piece), end() },
//                 end() returning what write() of the run does
//   read(name)    the bytes of a file written so far
//   files()       every file written so far, as write() returned it, in order
//
// Ended by finish() or, after an error, by fail().
function begin(plan) {
  watchExit();
  let at = plan;
  for (;;) {
    sure(at, false);
    const run = { ...at, made: null, hidden: "", work: "", written: [] };
    try {
      run.made = makeFolders(at);
    } catch (err) {
      throw refusal(`Cannot write to ${named(at.given)}: ${why(err)}`);
    }
    if (!at.named && !run.made) {
      at = byDefault(at.name, at.files);
      continue;
    }
    start(run);
    return run;
  }
}

function start(run) {
  try {
    hold(run.dir);
    sure(run);
    const hidden = path.join(run.dir, WORK_NAME);
    if (look(run) === "dead") clear(run);
    sure(run);
    try {
      makeOwnFolder(hidden);
    } catch (err) {
      throw err.code === "EEXIST" ? busy(run) : err;
    }
    run.hidden = hidden;
    writeFileIn(markOf(hidden), `${JSON.stringify({ pid: process.pid, host: os.hostname(), started: new Date().toISOString() })}\n`, 0o644);
    // What nobody may change before it goes to the out folder, whatever access that
    // gives it.
    run.work = path.join(hidden, "new");
    makeOwnFolder(run.work, 0o700);
  } catch (err) {
    throw failed(run, err);
  }
  Object.assign(
    run,
    {
      write: (name, bytes) => write(run, name, bytes), open: (name) => open(run, name),
      read: (name) => readFileIn(path.join(run.work, name)), files: () => run.written.map((file) => ({ ...file })),
    },
  );
  going.add(run);
  Object.assign(last, { given: run.given, done: false });
}

// The path of a file of the run's, its folder made where it is the first in it. A
// name is the kit's own words and numbers, or came through paths.js cleanName(), so
// one that leads anywhere else is a fault of the kit.
function placeOf(run, name) {
  const at = name.lastIndexOf("/");
  const folder = name.slice(0, Math.max(at, 0));
  const file = name.slice(at + 1);
  if ((folder && !FOLDERS.includes(folder)) || !file || file === ".." || file === "." || file.length > NAME_MOST || /[\\/\0]/.test(file)) throw new Error(`easycarouselkit does not write a file named ${named(name)}`);
  let dir = run.work;
  for (const part of folder ? folder.split("/") : []) {
    dir = path.join(dir, part);
    if (!isFolder(dir)) makeFolderIn(dir);
  }
  return path.join(dir, file);
}

function write(run, name, content) {
  const bytes = Buffer.from(content);
  writeFileIn(placeOf(run, name), bytes);
  const entry = { file: name, bytes: bytes.length, sha256: digest(bytes) };
  run.written.push(entry);
  return { ...entry };
}

function open(run, name) {
  const fd = fs.openSync(wayTo(placeOf(run, name)), "wx", 0o666);
  const sum = createHash("sha256");
  let bytes = 0;
  run.pieces = [...(run.pieces || []), fd];
  return {
    write(piece) {
      for (let at = 0; at < piece.length; ) at += fs.writeSync(fd, piece, at, piece.length - at);
      sum.update(piece);
      bytes += piece.length;
    },
    end() {
      closePiece(run, fd);
      const entry = { file: name, bytes, sha256: sum.digest("hex") };
      run.written.push(entry);
      return { ...entry };
    },
  };
}
function closePiece(run, fd) {
  if (!(run.pieces || []).includes(fd)) return;
  run.pieces = run.pieces.filter((each) => each !== fd);
  fs.closeSync(fd);
}

// Moves the finished files into the folder, carousel.json last, so that a folder
// with a carousel.json in it is whole. Where something came into the folder
// meanwhile, or one of the files the run was given changed, nothing is moved. A move
// that fails puts back what was moved.
function finish(run) {
  try {
    sure(run);
    stillGiven();
  } catch (err) {
    // No fault of the call: it happened while the run worked.
    throw new Error(err.message);
  }
  const came = others(inside(run.dir));
  if (came.length) throw new Error(
    `${named(came[0])} came into ${named(run.given)} while the run worked, and a run replaces nothing, so none of its files went in: run it again with another --out`,
  );
  // Held folders go on being held where they are moved; those inside them are let go
  // of first, as they are no longer where the run knows them.
  for (const folder of inWork(run.hidden).slice(1).reverse()) letGo(folder);
  const names = fs.readdirSync(inside(run.work)).sort((a, b) => (a === LAST) - (b === LAST) || (a < b ? -1 : 1));
  const placed = [];
  try {
    for (const name of names) {
      sure(run);
      if (exists(wayTo(path.join(run.dir, name)))) throw new Error(`${named(name)} came into the folder meanwhile`);
      rename(path.join(run.work, name), path.join(run.dir, name));
      placed.push(name);
    }
  } catch (err) {
    const stay = placed.reverse().filter((name) => {
      try {
        rename(path.join(run.dir, name), path.join(run.work, name));
        return false;
      } catch {
        return true;
      }
    });
    // Held once more, so that they go with the hidden folder.
    for (const folder of inWork(run.hidden).slice(1)) if (isFolder(folder)) hold(folder);
    throw new Error(
      `Could not move the slides into ${named(run.given)}: ${fullWords(err) ? why(err) : byNames(err.message)}. ${stay.length ? `${stay.map(named).join(", ")} could not be taken out again` : "Nothing was left there"}`,
    );
  }
  if (last.given === run.given) last.done = true;
  try {
    removeWork(run.hidden);
  } catch {
    // The files are in place; the empty hidden folder is all that stays.
  }
  release(run);
}

function release(run) {
  going.delete(run);
  for (const fd of run.pieces || []) closePiece(run, fd);
  [...inWork(run.hidden).reverse(), run.hidden, run.dir].forEach(letGo);
  forgetGiven();
}

// Ends a run that did not end well: its hidden folder and the folders it made go.
// Gives what a message adds of a folder it worked in that is no longer there under
// its name, or "".
function abandon(run) {
  const lost = lostOn(run.work || run.hidden || run.dir);
  const gone = lostOn(run.dir);
  for (const fd of run.pieces || []) closePiece(run, fd);
  if (run.hidden) {
    try {
      removeWork(run.hidden);
    } catch {
      // Gone with the next run into this folder.
    }
  }
  release(run);
  if (run.made && !gone) removeMade(run);
  return lost ? lostWords(lost) : "";
}
const also = (words) => (words ? `. ${words[0].toUpperCase()}${words.slice(1)}` : "");

// What the system's error says of a disk with no room, by its code, or "". Node has no
// name for a used up quota on some systems, only its number, 122.
const FULL = {
  ENOSPC: "No space is left on the disk of", EDQUOT: "The disk quota is used up on the disk of",
  EFBIG: "This system takes no file so large on the disk of",
};
const fullWords = (err) => FULL[err.errno === -122 ? "EDQUOT" : err.code] || "";

// The error of a run that ended by it, with the folders by their names. What the
// disk says as the folder is begun is a failure and no fault of the call. A code of
// the disk's comes only from what is written into the out folder: chrome.js tells of
// the temporary folder in words of its own.
function failed(run, err) {
  const lost = abandon(run);
  if (err.faults) return err;
  const full = fullWords(err);
  if (full) return new Error(`${full} ${named(run.given)}, so nothing was written there: make room, or give a folder on another disk as --out${also(lost)}`);
  err.message = byNames(err.message);
  delete err.lost;
  if (!err.message.includes(lost)) err.message += also(lost);
  return err;
}

// Ends a run by an error: Chrome first, as it would go on writing into its profile,
// then the files. Returns the error to be thrown.
function fail(run, err) {
  stopAll();
  return going.has(run) ? failed(run, err) : err;
}

// ─── a run stopped by a signal ────────────────────────────────────────────

// The signals that stop a run, with the code it ends with: those that end a process
// and can be caught, as Ctrl-C, Ctrl-\, a hang-up, and what a supervisor, a timer or a
// limit on processor time sends. Ctrl+Break sends SIGBREAK on Windows.
const SIGNALS = {
  SIGINT: 130, SIGTERM: 143, SIGHUP: 129,
  ...(process.platform === "win32" ? { SIGBREAK: 149 } : { SIGQUIT: 131, SIGUSR2: 140, SIGALRM: 142, SIGXCPU: 152 }),
};
// Raised again, these would write the whole process to a core file: the run ends with
// their code instead.
const CORE = new Set(["SIGQUIT", "SIGXCPU"]);
const watching = new Map();

// Written whole and at once, as the process ends next (lib/params.js writeAll()).
function say(fd, text) {
  try {
    require("./params").writeAll(fd, text);
  } catch {
    // Nobody is reading.
  }
}

// A run stopped with Ctrl-C or a kill ends Chrome, and its hidden folder and the
// folders it made go. It says so, and ends by that signal, so that a shell running
// the kit in a loop stops the loop too. Windows has no such signals; there the code
// says it, as it does for those of CORE.
function stopBySignal(signal) {
  if (stopping) return;
  stopping = true;
  stopAll();
  const lost = [...going].map(abandon).find(Boolean);
  const message = last.given === null ? "stopped" : last.done ? "" : `stopped, so nothing was written to ${named(last.given)}${also(lost)}`;
  if (message && asJson) say(1, `${toJson({ ok: false, error: message })}\n`);
  if (message) say(2, `easycarouselkit: ${terminal(shown(message))}\n`);
  for (const [name, listener] of watching) process.removeListener(name, listener);
  watching.clear();
  if (process.platform !== "win32" && !CORE.has(signal) && process.listenerCount(signal) === 0) {
    process.kill(process.pid, signal);
    // Only reached when the signal does not end the process.
    setTimeout(() => process.exit(SIGNALS[signal] || 143), 500);
    return;
  }
  process.exit(SIGNALS[signal] || 143);
}

// For the command line: from here to the end of the process a signal stops the run
// as above, also in the moment after it failed over that signal, as when Ctrl-C
// reaches Chrome first.
function stopOnSignals({ json = false } = {}) {
  asJson = json;
  watchExit();
  if (watching.size) return;
  for (const signal of Object.keys(SIGNALS)) {
    const listener = () => stopBySignal(signal);
    watching.set(signal, listener);
    process.on(signal, listener);
  }
}

const stopped = () => stopping;
const began = () => last.given !== null;

// A process that ends while a run is going, by an error nothing caught, ends Chrome
// and leaves no folder either. One that ends with code 0 then had nothing left to
// wait for, as when Chrome went away and nothing said so: the run did not end well,
// and that is said, with code 1.
let watchingExit = false;
function watchExit() {
  if (watchingExit) return;
  watchingExit = true;
  process.on("exit", (code) => {
    const runs = [...going];
    stopAll();
    const lost = runs.map(abandon).find(Boolean);
    if (!runs.length || code || process.exitCode) return;
    const message = `the run ended before it was done, so nothing was written to ${named(runs[runs.length - 1].given)}${also(lost)}`;
    if (asJson) say(1, `${toJson({ ok: false, error: message })}\n`);
    say(2, `easycarouselkit: ${terminal(shown(message))}\n`);
    process.exitCode = 1;
  });
}

module.exports = { nextFree, choose, byDefault, begin, finish, fail, stopOnSignals, stopped, began };
