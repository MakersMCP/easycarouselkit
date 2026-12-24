"use strict";

// No outside value on a command line: every way easycarouselkit starts, --params - on
// stdin, --params-once and --params with a file, and a copy of the skill run as an
// assistant runs it, with a canary, a word of its own, in every outside value: the
// words, the names of the outline's file, of the pictures and their folder, of the
// brand and font folders, the logo and the out folders, the fonts' families in
// brand.json and fonts.css, the font asked for by name and the sign. While they run,
// /proc is read every 50 ms; a preload notes every program the kit starts, which sees
// what 50 ms misses, as fc-match; and strace, where it is here, every program Chrome
// starts or tries to start. No process holds the canary in its command line or its
// environment, with no exception, as Chrome gets all of it through its pipe and
// fc-match through a file of its own. Chrome's profile, which stands on its command
// line, is under TMPDIR, which holds no canary. A --params-once file is gone before the
// first program starts, and the files a run writes hold the canary only where they
// hold the user's text or copies of the user's files.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { spawn, spawnSync } = require("node:child_process");
const { dir, CLI, LIB, WITHOUT_CHROME } = require("./helpers");
const { sq } = require("./chrome-helpers");
const { folder, svg, png, brandFolder, fontFolder, INTER } = require("./kits");
const { findChrome } = require(path.join(LIB, "chrome"));
const { findProgram } = require(path.join(LIB, "program"));

const skip = (process.platform !== "linux" && "reads /proc") || WITHOUT_CHROME;
const PRELOAD = path.join(__dirname, "fixtures", "canary-spawns.js");
// Where a run may write the user's text: the report, the PDF with its title and alt
// texts, the outline, and its copies of the brand, the fonts, the pictures and the logo.
const HOLDS = /^(CAROUSEL\.md|carousel\.json|carousel\.pdf|source\/.+)$/;

// The command SKILL.md gives, in its words, with the copy's folder and the file of
// parameters in the places it leaves for them.
function commandOfSkill(skill, params) {
  const text = fs.readFileSync(path.join(skill, "SKILL.md"), "utf8");
  const [, command] = /^```bash\n(.+)\n```$/m.exec(text);
  const [program, ...words] = command.split(/ (?![^<]*>)/).map((word) => word.replace("<skill>", skill).replace("<that file>", params));
  assert.equal(program, "node");
  return words;
}

// Why strace may not follow a program and all it starts here, or "". It stops them at
// their starts of programs alone (--seccomp-bpf, strace 5.3), not at each call of the
// system.
function noStrace() {
  const args = ["-f", "--seccomp-bpf", "-qq", "-e", "trace=execve", "-o", "/dev/null", "--", "true"];
  const probe = spawnSync("strace", args, { encoding: "utf8", timeout: 30_000 });
  return probe.status === 0 ? "" : `no strace that may follow a program here: ${String(probe.stderr || probe.error).trim()}`;
}

// Chrome under strace, by a script CHROME_PATH names: a file for each process, `log`
// and its number, so that no line of one is cut by another's.
function tracedChrome(log) {
  const wrapper = `${log}-chrome`;
  const trace = `strace -f -ff --seccomp-bpf -qq -s 65536 -e trace=execve,execveat -e signal=none -o ${sq(log)}`;
  fs.writeFileSync(wrapper, `#!/bin/sh\nexec ${trace} -- ${sq(findChrome())} "$@"\n`, { mode: 0o755 });
  return wrapper;
}

function startsIn(log) {
  const names = fs.readdirSync(path.dirname(log)).filter((name) => name.startsWith(`${path.basename(log)}.`));
  const lines = names.flatMap((name) => fs.readFileSync(path.join(path.dirname(log), name), "utf8").split("\n"));
  return lines.filter((line) => line.startsWith("exec"));
}

// A file of /proc, or "" for a process that ended or is another user's.
function proc(pid, name) {
  try {
    return fs.readFileSync(`/proc/${pid}/${name}`, "utf8");
  } catch {
    return "";
  }
}

// Every 50 ms, each process this user may read. One that holds the canary is named by
// its number, its program and which argument or variable holds it, never by their text,
// which would carry this computer's own variables into a test's log. It counts how
// often it read /proc through and notes whether it met the kit and Chrome, told by
// `marker` in their environment: a watcher that sees nothing fails the test.
function watcher(canary, { marker, scripts }) {
  const seen = new Set();
  const met = new Set();
  let scans = 0;
  const look = () => {
    for (const pid of fs.readdirSync("/proc").filter((name) => /^\d+$/.test(name))) {
      const args = proc(pid, "cmdline").split("\0");
      const variables = proc(pid, "environ").split("\0");
      const program = path.basename(args[0]);
      if (variables.includes(marker)) {
        if (args.some((arg) => scripts.includes(arg))) met.add("kit");
        if (/chrom/i.test(program)) met.add("Chrome");
      }
      args.forEach((arg, at) => arg.includes(canary) && seen.add(`${pid} ${program}: argument ${at}`));
      for (const variable of variables) if (variable.includes(canary)) seen.add(`${pid} ${program}: variable ${variable.split("=")[0]}`);
    }
    scans += 1;
  };
  look();
  const timer = setInterval(look, 50);
  return () => {
    clearInterval(timer);
    look();
    return { seen: [...seen], scans, met: [...met].sort() };
  };
}

// The kit's script, or a copy's, with its arguments, run to its end with the preload.
function runKit(words, { input = "", env }) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--require", PRELOAD, ...words], { cwd: dir, env });
    let [stdout, stderr] = ["", ""];
    child.stdout.on("data", (piece) => (stdout += piece));
    child.stderr.on("data", (piece) => (stderr += piece));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

test("no outside value stands on any process's command line or in its environment, however the kit is started, a --params-once file is gone before the first program starts, and a run writes the values only where the user's text and files belong", { skip }, async (t) => {
  const canary = `zqc${process.pid}k${Date.now().toString(36)}`;
  const base = path.join(dir, "canary");
  const at = (name) => path.join(base, name.replace("CANARY", canary));
  // folder() of kits.js makes these in the tests' folder; each moves to a name with
  // the canary in it.
  const named = (made, name) => {
    fs.mkdirSync(base, { recursive: true });
    fs.renameSync(made, at(name));
    return at(name);
  };
  const outline = `# ${canary}\nIt shows ${canary}\n\n# See it\n\n![The ${canary} board](shot-${canary}.png)\n`;
  const words = path.join(named(folder({ [`words ${canary}.md`]: outline }), "words CANARY"), `words ${canary}.md`);
  const pictures = named(folder({ [`shot-${canary}.png`]: png(300, 200) }), "pictures CANARY");
  const byName = { heading: `Head ${canary}`, body: `Body ${canary}` };
  const brand = named(brandFolder({ name: `Hopla ${canary}`, fonts: byName }), "brand CANARY");
  const face = [`Fam ${canary}`, "100 900", `inter ${canary}.woff2`];
  const files = { [`files/${face[2]}`]: fs.readFileSync(INTER) };
  const fonts = named(fontFolder([face], { roles: { heading: face[0], body: face[0] }, files }), "fonts CANARY");
  const logo = path.join(named(folder({ [`logo ${canary}.svg`]: svg() }), "logo CANARY"), `logo ${canary}.svg`);

  // A copy of the skill, as an assistant has it.
  const skill = path.join(dir, "canary-skill");
  fs.cpSync(path.join(__dirname, "..", "skills", "easycarouselkit"), skill, { recursive: true });
  const copy = path.join(skill, "scripts", "easycarouselkit.js");
  const file = (name, content) => {
    fs.writeFileSync(path.join(dir, name), content);
    return path.join(dir, name);
  };
  const spawns = file("canary-spawns.log", "");
  const untraced = noStrace();
  if (untraced) t.diagnostic(`${untraced}: the programs Chrome starts are seen through /proc alone`);
  const log = path.join(dir, "canary-strace");
  const traced = untraced ? {} : { CHROME_PATH: tracedChrome(log) };
  const env = { ...process.env, CANARY_WORDS: file("canary-words.txt", canary), CANARY_SPAWNS: spawns, ...traced };

  const [first, second, third, fourth] = ["one", "two", "three", "four"].map((name) => at(`out CANARY ${name}`));
  const runs = [
    {
      label: "--params -, the words as text, a brand whose fonts are asked for by name",
      how: "--params",
      object: { outline, brand, pictures, sign: canary, out: first },
    },
    {
      label: "--params-once, a file of words, the font folder and a logo, with a JPEG of each slide",
      how: "--params-once",
      object: { outline: words, brand, fonts, logo, pictures: [pictures], for: "tiktok,linkedin", json: true, out: second },
    },
    { label: "--params, a font by name", how: "--params", kept: true, object: { outline: words, pictures, font: `Font ${canary}`, out: third } },
    { label: "a copy of the skill by the command of its SKILL.md, a change of the second", how: "--params-once", bySkill: true, object: { carousel: second, sign: `new ${canary}`, out: fourth } },
  ];
  const stop = watcher(canary, { marker: `CANARY_SPAWNS=${spawns}`, scripts: [CLI, copy] });
  const began = Date.now();
  let watched;
  try {
    for (const [number, { label, how, bySkill = false, kept = false, object }] of runs.entries()) {
      const json = JSON.stringify(object);
      const params = kept || how === "--params-once" ? file(`canary-params-${number}.json`, json) : "";
      const once = how === "--params-once" ? { SPAWNED_WATCH: params } : {};
      const command = bySkill ? commandOfSkill(skill, params) : [CLI, how, params || "-"];
      const { status, stderr } = await runKit(command, { input: params ? "" : json, env: { ...env, ...once } });
      assert.equal(status, 0, `${label}: ${stderr}`);
      if (params) assert.equal(fs.existsSync(params), kept, `${label}: the file of parameters`);
    }
  } finally {
    watched = stop();
  }
  t.diagnostic(`/proc read through ${watched.scans} times in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  assert.deepEqual(watched.seen, []);
  assert.deepEqual(watched.met, ["Chrome", "kit"]);
  assert.ok(watched.scans >= 20, `/proc was read ${watched.scans} times`);

  const started = fs.readFileSync(spawns, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const programs = [...new Set(started.map(({ program }) => program))].sort();
  t.diagnostic(`${started.length} programs started by the kit: ${programs.join(", ")}`);
  assert.deepEqual(started.filter(({ argv, env: held }) => argv || held), []);
  assert.deepEqual(started.filter(({ watched: there }) => there === true), []);
  assert.ok(programs.some((program) => /chrom/i.test(program)), "Chrome started");
  if (findProgram("fc-match")) assert.ok(programs.includes("fc-match"), "fc-match started");
  if (!untraced) {
    const starts = startsIn(log);
    t.diagnostic(`${starts.length} starts of programs by Chrome and its helpers`);
    assert.equal(starts.filter((line) => line.includes(canary)).length, 0);
    for (const own of ['"--user-data-dir=', '"--type=']) {
      assert.ok(starts.some((line) => line.includes(own)), `strace saw no start with ${own}`);
    }
  }

  // What the runs wrote, in UTF-8 and UTF-16, as a PDF has its texts.
  const texts = [Buffer.from(canary), Buffer.from(canary, "utf16le"), Buffer.from(canary, "utf16le").swap16()];
  for (const out of [first, second, third, fourth]) {
    const wrote = fs.readdirSync(out, { recursive: true }).filter((name) => fs.statSync(path.join(out, name)).isFile());
    const holding = wrote.filter((name) => texts.some((text) => fs.readFileSync(path.join(out, name)).includes(text)));
    assert.deepEqual(holding.filter((name) => !HOLDS.test(name)), []);
    for (const report of ["CAROUSEL.md", "carousel.json", "source/outline.md"]) {
      assert.ok(holding.includes(report), `${report} in ${holding}`);
    }
  }
});
