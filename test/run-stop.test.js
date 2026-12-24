"use strict";

// Runs that are stopped, killed or meet another one, each a kit of its own held in
// the middle of its work (fixtures/stand-ins.js).

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { spawn } = require("node:child_process");
const { dir, CLI } = require("./helpers");

const posix = { skip: process.platform === "win32" && "needs a POSIX signal", timeout: 60000 };
const STAND_INS = path.join(__dirname, "fixtures", "stand-ins.js");
const HIDDEN = ".easycarouselkit-work";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (is) => {
  for (const began = Date.now(); !is(); await wait(10)) assert.ok(Date.now() - began < 40_000, `still waited for after 40 s: ${is}`);
};
const all = (name) => fs.readdirSync(name, { recursive: true }).map(String).sort();
// One that has ended and that no process has taken away yet (state Z) is gone too: the
// first process of a container on GitHub's machines takes none away.
const alive = (pid) => {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat[stat.lastIndexOf(")") + 2] !== "Z";
  } catch {
    return process.platform !== "linux";
  }
};

// A run of the kit in `at`, held once it has written its first slide where `hold`
// is true: { child, ended, held(), go(), pid() of what stands in for Chrome }.
let runs = 0;
// What a run of one slide says as it begins to draw, unless JSON was asked for.
const DRAWING = "Drawing 1 slide...\n";
// None is left by a test that failed.
const children = [];
process.on("exit", () => children.forEach((child) => child.kill("SIGKILL")));
function start(at, argv, { hold = true } = {}) {
  const mark = path.join(dir, `mark-${++runs}`);
  fs.mkdirSync(at, { recursive: true });
  const env = { ...process.env, STAND_IN_CHILD: `${mark}-child`, ...(hold ? { STAND_IN_HOLD: mark } : {}) };
  const child = spawn(process.execPath, ["--require", STAND_INS, CLI, ...argv], { cwd: at, env, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  const out = { stdout: "", stderr: "" };
  for (const name of ["stdout", "stderr"]) child[name].on("data", (data) => (out[name] += data));
  const ended = new Promise((resolve) => child.on("close", (code, signal) => resolve({ code, signal, ...out })));
  return { child, ended, held: () => until(() => fs.existsSync(mark)), go: () => fs.writeFileSync(`${mark}.go`, ""), pid: () => Number(fs.readFileSync(`${mark}-child`, "utf8")) };
}

test("a run stopped by a signal ends by it, or by its code where the signal would write a core file, says that nothing was written, on stdout too where JSON was asked for, ends the browser and leaves no folder", posix, async () => {
  const byName = "easycarouselkit-find-the-leak";
  // Raised again, the two with a code would write a core file (lib/folder.js CORE).
  for (const [signal, argv, out, code = null] of [
    ["SIGTERM", ["--json"], byName], ["SIGINT", ["--out", "deep/slides"], "deep/slides"], ["SIGHUP", [], byName],
    ["SIGQUIT", ["--json"], byName, 131], ["SIGXCPU", [], byName, 152], ["SIGUSR2", [], byName], ["SIGALRM", [], byName],
  ]) {
    const at = path.join(dir, `stop-${signal}`);
    const run = start(at, ["# Find the leak", ...argv]);
    await run.held();
    assert.ok(fs.existsSync(path.join(at, out, HIDDEN, "new", "01.png")));
    run.child.kill(signal);
    const end = await run.ended;
    const said = `stopped, so nothing was written to ${out}`;
    const json = argv[0] === "--json";
    assert.deepEqual([end.signal, end.code, end.stderr], [code ? null : signal, code, `${json ? "" : DRAWING}easycarouselkit: ${said}\n`]);
    assert.equal(end.stdout, json ? `${JSON.stringify({ ok: false, error: said })}\n` : "");
    await until(() => !alive(run.pid()));
    assert.deepEqual(all(at), []);
  }
});

test("a run killed outright leaves its hidden folder alone, and the next run into that folder takes it away and goes on", posix, async () => {
  const at = path.join(dir, "killed");
  const run = start(at, ["# One", "--out", "slides"]);
  await run.held();
  run.child.kill("SIGKILL");
  await run.ended;
  process.kill(run.pid(), "SIGKILL");
  assert.deepEqual(fs.readdirSync(path.join(at, "slides")), [HIDDEN]);
  const next = await start(at, ["# Two", "--out", "slides"], { hold: false }).ended;
  assert.deepEqual([next.code, next.stdout], [0, "1 slides in slides, next slides-2\n"]);
  assert.ok(!all(path.join(at, "slides")).some((name) => name.startsWith(HIDDEN)));
  assert.equal(fs.readFileSync(path.join(at, "slides", "01.png"), "utf8"), "slide Two");
});

test("of two runs into one folder the second is refused with exit code 2 while the first works, and two with no --out each make a folder of their own", posix, async () => {
  const at = path.join(dir, "two");
  const first = start(at, ["# One", "--out", "slides"]);
  await first.held();
  const second = await start(at, ["# Two", "--out", "slides"], { hold: false }).ended;
  assert.deepEqual([second.code, second.stdout, second.stderr], [2, "", "easycarouselkit: Another easycarouselkit run is writing to slides: wait for it to end, or give a folder that is not there yet, such as slides-2\n"]);
  first.go();
  assert.equal((await first.ended).code, 0);
  assert.equal(fs.readFileSync(path.join(at, "slides", "01.png"), "utf8"), "slide One");

  const each = [1, 2, 3].map(() => start(at, ["# Same words"]));
  await Promise.all(each.map((run) => run.held()));
  for (const run of each) run.go();
  const ends = await Promise.all(each.map((run) => run.ended));
  assert.deepEqual(ends.map((end) => end.stdout).sort(), ["1 slides in easycarouselkit-same-words\n", "1 slides in easycarouselkit-same-words-2\n", "1 slides in easycarouselkit-same-words-3\n"].sort());
});

test("a file that comes into the folder while the run works ends it with code 1, and that file alone stays", posix, async () => {
  const at = path.join(dir, "came");
  const run = start(at, ["# One", "--out", "slides"]);
  await run.held();
  fs.writeFileSync(path.join(at, "slides", "mine.txt"), "mine");
  run.go();
  const end = await run.ended;
  const why = "mine.txt came into slides while the run worked, and a run replaces nothing, so none of its files went in";
  assert.deepEqual([end.code, end.stdout, end.stderr], [1, "", `${DRAWING}easycarouselkit: ${why}: run it again with another --out\n`]);
  assert.deepEqual(all(at), ["slides", path.join("slides", "mine.txt")]);
  await until(() => !alive(run.pid()));
});
