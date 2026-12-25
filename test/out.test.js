"use strict";

// The folder a run writes (lib/folder.js): one that is not there or is empty, never
// one that holds anything; the hidden folder in it that a run works in, which is the
// lock too; and that a run leaves its files whole or nothing at all.

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { spawn, spawnSync } = require("node:child_process");
const { dir, CLI, LIB } = require("./helpers");
const folder = require(path.join(LIB, "folder"));
const { WORK_NAME } = require(path.join(LIB, "paths"));

const WINDOWS = process.platform === "win32";
const posix = { skip: WINDOWS && "needs links and modes of a POSIX system" };
// A run names its folder from the one it starts in.
process.chdir(dir);
const make = (name, files = {}) => {
  fs.mkdirSync(name, { recursive: true });
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(name, file), text);
};
const all = (name) => fs.readdirSync(name, { recursive: true }).map(String).sort();
const refusal = (words) => (err) => {
  assert.equal(err.name, "Faults", err.stack);
  assert.equal(err.message, words);
  return true;
};
const failure = (words) => (err) => {
  assert.equal(err.name, "Error", err.stack);
  if (words instanceof RegExp) assert.match(err.message, words);
  else assert.equal(err.message, words);
  return true;
};
// What a killed run leaves: its hidden folder with some of its files and its mark.
const left = (name, owner = { pid: 2 ** 22 + 1, host: os.hostname(), started: new Date().toISOString() }) => {
  make(path.join(name, WORK_NAME, "new", "source", "fonts"));
  fs.writeFileSync(path.join(name, WORK_NAME, "new", "01.png"), "half");
  fs.writeFileSync(path.join(name, WORK_NAME, "new", "source", "fonts", "a.woff2"), "half");
  fs.writeFileSync(path.join(name, WORK_NAME, "owner.json"), typeof owner === "string" ? owner : JSON.stringify(owner));
};

test("the next free folder is named beside the one that is taken: -2 and on, the next of a row for one that is in it, and a number of the name's own stays", () => {
  for (const name of [
    "next/slides", "next/slides-3", "next/row", "next/row-2", "next/ios-18", "next/taken", "next/taken-2", "next/taken-3",
  ]) make(name);
  assert.equal(folder.nextFree("next/slides"), "next/slides-2");
  assert.equal(folder.nextFree("next/taken"), "next/taken-4");
  assert.equal(folder.nextFree("next/row-2"), "next/row-3");
  assert.equal(folder.nextFree("next/ios-18"), "next/ios-18-2");
  assert.equal(folder.nextFree("."), "easycarouselkit-slides");
  assert.equal(folder.nextFree(path.resolve("next/slides")), path.resolve("next/slides-2"));
  const long = `next/${"n".repeat(255)}`;
  assert.equal(folder.nextFree(long), `next/${"n".repeat(251)}-2`);
});

test("--out takes a folder that is not there or is empty, and refuses one that holds anything, a hidden file too, a file, and one it may not write in, naming the next free one", posix, () => {
  make("choose/empty");
  make("choose/full", { "notes.txt": "mine" });
  make("choose/hidden", { ".env": "" });
  make("choose/carousel", { "carousel.json": "{}", "01.png": "" });
  fs.writeFileSync("choose/file", "");
  assert.equal(folder.choose("choose/empty").dir, path.resolve("choose/empty"));
  assert.equal(folder.choose("choose/new/deep").named, true);
  assert.equal(fs.existsSync("choose/new"), false);
  assert.throws(
    () => folder.choose("choose/full"),
    refusal("choose/full holds notes.txt already, and a run replaces nothing: give a folder that is not there yet, such as choose/full-2"),
  );
  assert.throws(
    () => folder.choose("choose/hidden"),
    refusal("choose/hidden holds .env already, and a run replaces nothing: give a folder that is not there yet, such as choose/hidden-2"),
  );
  assert.throws(
    () => folder.choose("choose/carousel"),
    refusal(
      "choose/carousel holds carousel.json already, and a run replaces nothing: give a folder that is not there yet, such as choose/carousel-2",
    ),
  );
  assert.throws(() => folder.choose("choose/file"), refusal("Cannot write to choose/file: it is a file"));
  assert.throws(
    () => folder.choose("choose/file/in"),
    refusal(`Cannot write to choose/file/in: ${path.resolve("choose/file")} is a file, not a folder`),
  );
  fs.symlinkSync("nowhere", "choose/link");
  assert.throws(
    () => folder.choose("choose/link"),
    refusal(
      "Cannot write to choose/link: it is a link, and easycarouselkit writes to no folder that is one: give the folder it leads to as --out",
    ),
  );
  if (process.getuid() === 0) return;
  make("choose/shut");
  fs.chmodSync("choose/shut", 0o555);
  assert.throws(() => folder.choose("choose/shut/new"), refusal("Cannot write to choose/shut/new: permission denied"));
});

test("a folder with nothing in it but what a computer puts there by itself is empty: it is taken, those files stay and the run's own lie beside them", () => {
  const byComputer = { ".DS_Store": "a", "Thumbs.db": "b", "desktop.ini": "c" };
  make("system/there", byComputer);
  const run = folder.begin(folder.choose("system/there"));
  run.write("01.png", "one");
  // One that comes as the slides are looked at while the run works is no reason to stop either.
  make("system/watched");
  const second = folder.begin(folder.choose("system/watched"));
  second.write("01.png", "one");
  make("system/watched", { ".DS_Store": "a", "Desktop.ini": "c" });
  // Of two runs into one such folder the second finds the first.
  assert.throws(() => folder.choose("system/there"), /^Faults: Another easycarouselkit run is writing to system\/there/);
  for (const each of [run, second]) folder.finish(each);
  assert.deepEqual(all("system/there"), [".DS_Store", "01.png", "Thumbs.db", "desktop.ini"]);
  assert.deepEqual(Object.keys(byComputer).map((name) => fs.readFileSync(path.join("system/there", name), "utf8")), ["a", "b", "c"]);
  assert.deepEqual(all("system/watched"), [".DS_Store", "01.png", "Desktop.ini"]);
  // What a killed run left beside them goes, and a run that fails leaves them.
  make("system/killed", byComputer);
  left("system/killed");
  folder.fail(folder.begin(folder.choose("system/killed")), new Error("x"));
  assert.deepEqual(all("system/killed"), Object.keys(byComputer).sort());
  // Beside anything else they change nothing, the refusal names that, and a folder by such a name is somebody's.
  make("system/mine", { ...byComputer, "notes.txt": "mine" });
  assert.throws(() => folder.choose("system/mine"), /^Faults: system\/mine holds notes\.txt already/);
  make("system/folder/Thumbs.db");
  assert.throws(() => folder.choose("system/folder"), /^Faults: system\/folder holds Thumbs\.db already/);
});

test("a folder that is a link out of the folder the run starts in is refused before any work, and by its real path taken", posix, () => {
  const elsewhere = fs.mkdtempSync(path.join(dir, "elsewhere-"));
  make("led");
  fs.symlinkSync(elsewhere, "led/out");
  process.chdir("led");
  try {
    assert.throws(() => folder.choose("out/slides"), (err) => /^Cannot write to out\/slides: out, on its way, is a link that leads out of the folder easycarouselkit runs in: /.test(err.message));
    assert.deepEqual(all(elsewhere), []);
    const real = path.join(fs.realpathSync(elsewhere), "slides");
    assert.equal(folder.choose(real).dir, real);
  } finally {
    process.chdir(dir);
  }
});

test("a run's files come in a hidden folder that nobody else may write in and move out of it whole, carousel.json last, with the size and the SHA-256 of each", () => {
  const run = folder.begin(folder.choose("whole/slides"));
  if (!WINDOWS) for (const at of [WORK_NAME, `${WORK_NAME}/new`]) assert.equal(
    fs.statSync(path.join("whole/slides", at)).mode & 0o022, 0, at,
  );
  const sum = (text) => crypto.createHash("sha256").update(text).digest("hex");
  assert.deepEqual(run.write("01.png", "one"), { file: "01.png", bytes: 3, sha256: sum("one") });
  const pdf = run.open("carousel.pdf");
  for (const piece of ["a", "bc"]) pdf.write(Buffer.from(piece));
  assert.deepEqual(pdf.end(), { file: "carousel.pdf", bytes: 3, sha256: sum("abc") });
  for (const name of ["source/fonts/Inter.woff2", "source/outline.md", "jpg/01.jpg", "carousel.json"]) run.write(name, name);
  assert.equal(run.read("source/outline.md").toString(), "source/outline.md");
  assert.deepEqual(all("whole/slides").filter((name) => !name.startsWith(WORK_NAME)), []);
  // The order they move in is the one the disk is asked in.
  const { renameSync } = fs;
  const moved = [];
  fs.renameSync = (from, to) => {
    if (!moved.includes(path.basename(to))) moved.push(path.basename(to));
    return renameSync(from, to);
  };
  try {
    folder.finish(run);
  } finally {
    fs.renameSync = renameSync;
  }
  assert.deepEqual(moved, ["01.png", "carousel.pdf", "jpg", "source", "carousel.json"]);
  assert.deepEqual(
    all("whole/slides"),
    [
      "01.png", "carousel.json", "carousel.pdf", "jpg", "jpg/01.jpg", "source", "source/fonts", "source/fonts/Inter.woff2",
      "source/outline.md",
    ].map((name) => path.normalize(name)),
  );
  assert.deepEqual(
    run.files().map((each) => each.file),
    ["01.png", "carousel.pdf", "source/fonts/Inter.woff2", "source/outline.md", "jpg/01.jpg", "carousel.json"],
  );
});

test("a run writes no file outside its folder or in one it does not know, whatever its name, and never one twice", () => {
  const run = folder.begin(folder.choose("names"));
  for (const name of [
    "../a", "a/b", "source/../a", "/etc/a", "source/fonts/..", "source/fonts/", "", "source\\a", "a\0b", "n".repeat(256),
  ]) assert.throws(() => run.write(name, "x"), /^Error: easycarouselkit does not write a file named /, name);
  run.write("01.png", "one");
  assert.throws(() => run.write("01.png", "two"), (err) => err.code === "EEXIST");
  folder.fail(run, new Error("x"));
  assert.equal(fs.existsSync("names"), false);
});

test("a run that fails takes away its files and the folders it made, and leaves one that was there as it was", () => {
  make("fails/there");
  for (const out of ["fails/new/deep", "fails/there"]) {
    const run = folder.begin(folder.choose(out));
    run.write("source/pictures/a.png", "a");
    run.open("carousel.pdf").write(Buffer.from("a"));
    const err = folder.fail(run, new Error("it broke"));
    assert.equal(err.message, "it broke");
  }
  assert.deepEqual(all("fails"), ["there"]);
});

test("a disk with no room left ends the run in words that name the folder and what helps, wherever a file of the run's meets it, and nothing stays", () => {
  const help = ", so nothing was written there: make room, or give a folder on another disk as --out";
  const { writeFileSync, writeSync } = fs;
  const refusing = (told, at) => (first, ...more) => {
    if (typeof first === "number" || path.basename(String(first)) === at) throw Object.assign(new Error("ENOSPC: no space left on device, write"), told);
    return writeFileSync(first, ...more);
  };
  for (const [told, at, words] of [
    [{ code: "ENOSPC" }, "01.png", "No space is left on the disk of full/new"],
    [{ code: "ENOSPC" }, "owner.json", "No space is left on the disk of full/new"],
    [{ code: "EDQUOT" }, "01.png", "The disk quota is used up on the disk of full/new"],
    [{ errno: -122, code: "Unknown system error -122" }, "carousel.pdf", "The disk quota is used up on the disk of full/new"],
    [{ code: "EFBIG" }, "carousel.pdf", "This system takes no file so large on the disk of full/new"],
  ]) {
    let run;
    let said;
    Object.assign(fs, { writeFileSync: refusing(told, at), writeSync: refusing(told, at) });
    try {
      run = folder.begin(folder.choose("full/new"));
      run.write("01.png", "one");
      run.open("carousel.pdf").write(Buffer.from("a"));
    } catch (err) {
      said = run ? folder.fail(run, err) : err;
    } finally {
      Object.assign(fs, { writeFileSync, writeSync });
    }
    assert.equal(said.message, words + help, at);
    assert.equal(said.faults, undefined);
    assert.equal(fs.existsSync("full"), false);
  }
});

test("what comes into the folder while a run works, and an input that changed meanwhile, end it with nothing moved, and what came stays", () => {
  const run = folder.begin(folder.choose("came"));
  run.write("01.png", "one");
  fs.writeFileSync("came/mine.txt", "mine");
  assert.throws(
    () => folder.finish(run),
    failure(
      "mine.txt came into came while the run worked, and a run replaces nothing, so none of its files went in: run it again with another --out",
    ),
  );
  folder.fail(run, new Error("x"));
  assert.deepEqual(all("came"), ["mine.txt"]);

  const { readBytes } = require(path.join(LIB, "files"));
  fs.writeFileSync("given.md", "# One");
  // A file read more than once, as a picture is, has to stay as it was.
  readBytes("given.md", 100, "an outline", { again: true });
  const next = folder.begin(folder.choose("changed"));
  next.write("01.png", "one");
  fs.writeFileSync("given.md", "# Two of them");
  assert.throws(() => folder.finish(next), failure(/given\.md/));
  folder.fail(next, new Error("x"));
  assert.equal(fs.existsSync("changed"), false);
});

test("a move that fails puts back what was moved, and the run ends with nothing in the folder", () => {
  make("undone");
  const run = folder.begin(folder.choose("undone"));
  for (const name of ["01.png", "02.png", "source/fonts/a.woff2", "carousel.json"]) run.write(name, name);
  const { renameSync } = fs;
  fs.renameSync = (from, to) => {
    if (path.basename(to) === "carousel.json") throw Object.assign(
      new Error("ENOSPC: no space left on device, rename"), { code: "ENOSPC" },
    );
    return renameSync(from, to);
  };
  let said;
  try {
    folder.finish(run);
  } catch (err) {
    said = err;
  } finally {
    fs.renameSync = renameSync;
  }
  assert.equal(said.message, "Could not move the slides into undone: no space is left on the disk. Nothing was left there");
  assert.equal(folder.fail(run, said), said);
  assert.deepEqual(all("undone"), []);
});

test("the default folder is the name the words give, or the first of -2 and on that is free, also where another run takes it first", () => {
  assert.equal(folder.byDefault("easycarouselkit-tip").given, "easycarouselkit-tip");
  make("easycarouselkit-tip");
  assert.equal(folder.byDefault("easycarouselkit-tip").given, "easycarouselkit-tip-2");
  // An empty one by the name is somebody's too.
  const plan = folder.byDefault("easycarouselkit-tip");
  make("easycarouselkit-tip-2", { "01.png": "" });
  const run = folder.begin(plan);
  assert.equal(run.given, "easycarouselkit-tip-3");
  folder.fail(run, new Error("x"));
  assert.equal(fs.existsSync("easycarouselkit-tip-3"), false);
});

test("a folder another run is writing to is refused, and what a killed run left goes with the next run; what no run made stays and is told", () => {
  const run = folder.begin(folder.choose("busy"));
  const busy = refusal(
    "Another easycarouselkit run is writing to busy: wait for it to end, or give a folder that is not there yet, such as busy-2",
  );
  assert.throws(() => folder.choose("busy"), busy);
  // One that looked before the other began finds it too.
  assert.throws(() => folder.begin({ ...folder.choose("late"), dir: path.resolve("busy"), given: "busy" }), busy);
  run.write("01.png", "one");
  folder.finish(run);
  assert.deepEqual(all("busy"), ["01.png"]);

  left("killed");
  const next = folder.begin(folder.choose("killed"));
  next.write("02.png", "two");
  folder.finish(next);
  assert.deepEqual(all("killed"), ["02.png"]);

  // One of another computer counts as going on for a day.
  const hour = 3600 * 1000;
  const elsewhere = (ago) => ({ pid: 1, host: "another-computer", started: new Date(Date.now() - ago).toISOString() });
  left("afar", elsewhere(hour));
  assert.throws(() => folder.choose("afar"), /^Faults: Another easycarouselkit run is writing to afar/);
  fs.writeFileSync(path.join("afar", WORK_NAME, "owner.json"), JSON.stringify(elsewhere(25 * hour)));
  folder.choose("afar");

  // A folder by that name with no mark of a run.
  make(path.join("strange", WORK_NAME), { "notes.txt": "mine" });
  assert.throws(
    () => folder.choose("strange"),
    refusal(`strange holds ${WORK_NAME} already, and a run replaces nothing: give a folder that is not there yet, such as strange-2`),
  );
  for (const owner of ["{", "[]", '{"pid": "1"}', " ".repeat(5000)]) {
    left(`odd-${owner.length}`, owner);
    assert.throws(() => folder.choose(`odd-${owner.length}`), /holds \.easycarouselkit-work already/, owner.slice(0, 9));
  }
});

// A process that has ended and that nobody took up, so its number still
// answers, as in many a container: what the shell turns into never asks for
// the child it started. The shell itself does, before its next words, so the
// child is ended once the shell has turned. Beside it one that runs.
async function untaken(t) {
  const keeper = spawn("/bin/sh", ["-c", "sleep 60 & echo $!; exec sleep 60"], { stdio: ["ignore", "pipe", "ignore"] });
  t.after(() => keeper.kill("SIGKILL"));
  const pid = Number(await new Promise((resolve) => keeper.stdout.once("data", resolve)));
  const told = (of, file) => fs.readFileSync(`/proc/${of}/${file}`, "latin1");
  const until = async (what, holds) => {
    for (const began = Date.now(); !holds(); await new Promise((resolve) => setTimeout(resolve, 5))) assert.ok(Date.now() - began < 40_000, what);
  };
  await until("the shell turns into the other program", () => told(keeper.pid, "cmdline").startsWith("sleep"));
  process.kill(pid, "SIGKILL");
  await until("the child ends", () => /\) Z/.test(told(pid, "stat")));
  process.kill(pid, 0);
  return { ended: pid, runs: keeper.pid };
}

test("a run that was killed is over where no process takes it up, though its number still answers", { skip: process.platform !== "linux" && "reads /proc", timeout: 60_000 }, async (t) => {
  const { ended, runs } = await untaken(t);
  const owner = (pid) => ({ pid, host: os.hostname(), started: new Date().toISOString() });
  left("untaken", owner(runs));
  assert.throws(() => folder.choose("untaken"), /^Faults: Another easycarouselkit run is writing to untaken/);
  fs.writeFileSync(path.join("untaken", WORK_NAME, "owner.json"), JSON.stringify(owner(ended)));
  const next = folder.begin(folder.choose("untaken"));
  next.write("01.png", "one");
  folder.finish(next);
  assert.deepEqual(all("untaken"), ["01.png"]);
});

test("a killed run's folder with something in it no run made stays with it, and the refusal says so", () => {
  left("odd-inside");
  fs.writeFileSync(path.join("odd-inside", WORK_NAME, "new", "source", "fonts", "mine"), "");
  fs.mkdirSync(path.join("odd-inside", WORK_NAME, "mine"));
  assert.throws(
    () => folder.begin(folder.choose("odd-inside")),
    /^Faults: Cannot write to odd-inside: a killed run left \.easycarouselkit-work there, and it could not be removed \(it holds \w+\); remove it, or give a folder that is not there yet, such as odd-inside-2$/,
  );
  assert.ok(fs.existsSync(path.join("odd-inside", WORK_NAME, "mine")));
});

test("a folder in a place that makes none, as /proc, is refused in words and does not go round without end", {
  skip: process.platform !== "linux" && "needs /proc", timeout: 30000,
}, () => {
  const { accessSync } = fs;
  // As for root, whom the look before any work stops nowhere.
  fs.accessSync = () => {};
  try {
    const plan = folder.choose("/proc/easycarouselkit/slides");
    assert.throws(() => folder.begin(plan), /^Faults: Cannot write to \/proc\/easycarouselkit\/slides: no such file$/);
  } finally {
    fs.accessSync = accessSync;
  }
});

test("others can neither read a run's files before they are in place nor put any there, whatever the umask lets them", {
  skip: WINDOWS && "no such modes on Windows",
}, () => {
  const before = process.umask(0);
  try {
    const run = folder.begin(folder.choose("open"));
    assert.equal(fs.statSync(path.join("open", WORK_NAME, "new")).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join("open", WORK_NAME)).mode & 0o022, 0);
    run.write("01.png", "one");
    folder.finish(run);
  } finally {
    process.umask(before);
  }
  assert.equal(fs.statSync("open/01.png").mode & 0o777, 0o666);
});

test("a folder that comes to have the name of the one a run works in is left as it was, and the run says its own was moved away", {
  skip: process.platform !== "linux" && "folders are held by what they are on Linux",
}, () => {
  make("held");
  const run = folder.begin(folder.choose("held"));
  run.write("01.png", "one");
  fs.renameSync("held", "held-away");
  make("held", { "mine.txt": "mine" });
  const err = (() => {
    try {
      return folder.finish(run);
    } catch (thrown) {
      return folder.fail(run, thrown);
    }
  })();
  assert.match(
    err.message,
    /^Cannot write to held: another folder came in its place while the run worked\. Something else took the place of the folder .*held meanwhile, and nothing was moved or removed through it$/,
  );
  assert.deepEqual(all("held"), ["mine.txt"]);
});

test("a run through the command line makes the folder the words name, writes the text and the brand into source/, and gives the summary, or its values as JSON", () => {
  const kit = (...argv) => spawnSync(
    process.execPath, ["--require", path.join(__dirname, "fixtures", "stand-ins.js"), CLI, ...argv],
    { cwd: path.join(dir, "line"), encoding: "utf8", timeout: 60000 },
  );
  make("line/acme");
  const text = "# Find the leak\n\n# Then mend it\nwith one turn";
  const first = kit(text, "--brand", "acme");
  // Each step is told as it begins, so that whoever waits knows what for.
  assert.deepEqual(
    [first.status, first.stderr, first.stdout],
    [0, "Drawing 2 slides...\nMaking the PDF...\n", "2 slides in easycarouselkit-find-the-leak\n"],
  );
  const quiet = kit("# A card", "--out", "card");
  assert.deepEqual([quiet.status, quiet.stderr], [0, "Drawing 1 slide...\n"]);
  assert.deepEqual(
    all("line/easycarouselkit-find-the-leak"),
    [
      "01.png", "02.png", "CAROUSEL.md", "carousel.json", "carousel.pdf", "sheet.jpg", "source", "source/brand", "source/brand/brand.json",
      "source/outline.md",
    ].map((name) => path.normalize(name)),
  );
  assert.equal(fs.readFileSync("line/easycarouselkit-find-the-leak/source/outline.md", "utf8"), text);
  const second = kit(text, "--json");
  const said = JSON.parse(second.stdout);
  assert.equal(second.stderr, "");
  assert.deepEqual([said.ok, said.dir, said.slides.length], [true, "easycarouselkit-find-the-leak-2", 2]);
  const { ok, dir: where, ...facts } = said;
  assert.deepEqual(JSON.parse(fs.readFileSync("line/easycarouselkit-find-the-leak-2/carousel.json", "utf8")), facts);
  const named = kit(text, "--out", "mine/v1");
  assert.equal(named.stdout, "2 slides in mine/v1, next mine/v1-2\n");
  const again = kit(text, "--out", "mine/v1");
  assert.deepEqual([again.status, again.stdout], [2, ""]);
  assert.equal(
    again.stderr,
    "easycarouselkit: mine/v1 holds carousel.json already, and a run replaces nothing: give a folder that is not there yet, such as mine/v1-2\n",
  );
});

test("words that do not fit end the run with exit code 2 and the list of them, a drawing that breaks with 1, and no folder of either stays", () => {
  const kit = (text, ...argv) => spawnSync(
    process.execPath, ["--require", path.join(__dirname, "fixtures", "stand-ins.js"), CLI, text, ...argv],
    { cwd: path.join(dir, "ends"), encoding: "utf8", timeout: 60000 },
  );
  make("ends");
  const wrong = kit("# One\n# FAULT\n# FAULT too", "--json");
  assert.equal(wrong.status, 2);
  assert.equal(
    wrong.stderr,
    "easycarouselkit: Nothing was made: 2 things in the outline do not work.\n- slide 2 (text, line 2): does not fit\n- slide 3 (text, line 3): does not fit\n",
  );
  assert.deepEqual(
    JSON.parse(wrong.stdout), { ok: false, error: "slide 2 (text, line 2): does not fit; slide 3 (text, line 3): does not fit" },
  );
  const broken = kit("# One\n# BREAK", "--out", "deep/out");
  assert.deepEqual([broken.status, broken.stdout, broken.stderr], [1, "", "Drawing 2 slides...\neasycarouselkit: the drawing broke\n"]);
  // The faults of the files are told together, before any drawing.
  fs.writeFileSync("wrong.md", "words\n# One");
  const both = kit("../wrong.md", "--brand", "nowhere");
  assert.equal(
    both.stderr,
    'easycarouselkit: Nothing was made: 2 things do not work.\n- There is no folder "nowhere"\n- line 1: stands before the first slide\n',
  );
  assert.deepEqual(all("ends"), []);
  // A file of parameters that went is told below such a list, and behind a refusal that stands alone.
  const once = (parameters) => {
    fs.writeFileSync("ends/job.json", JSON.stringify(parameters));
    return kit("--params-once", "job.json");
  };
  const listed = once({ outline: "# One\n# FAULT\n# FAULT too" });
  assert.deepEqual(listed.stderr.split("\n").slice(-4), [
    "- slide 2 (text, line 2): does not fit", "- slide 3 (text, line 3): does not fit",
    "job.json was removed; write a new one for the next run.", "",
  ]);
  assert.ok(once({ outline: "# One", brand: "nowhere" }).stderr.endsWith('There is no folder "nowhere", and job.json was removed\n'));
  assert.deepEqual(all("ends"), []);
  // Words that are refused before the file is taken leave it, and the answer says that too.
  const refused = once({ outline: "words\n# One" });
  assert.deepEqual([refused.status, refused.stderr], [2, "easycarouselkit: Nothing was made: 1 thing in the outline does not work.\n"
    + "- line 1: stands before the first slide\njob.json was left as it was: change the outline in it and run it again.\n"]);
  assert.deepEqual(JSON.parse(once({ outline: "words\n# One", json: true }).stdout), {
    ok: false, error: "line 1: stands before the first slide, and job.json was left as it was",
  });
  assert.deepEqual(all("ends"), ["job.json"]);
});
