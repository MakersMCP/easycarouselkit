"use strict";

// The kit as a program or a person starts it: what it prints and where, its exit
// code, and that nothing is left behind.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { dir, cli, withParams } = require("./helpers");
const { noFile } = require("./params-kit");
const { USAGE } = require("../skills/easycarouselkit/scripts/easycarouselkit");

const write = (name, text) => fs.writeFileSync(path.join(dir, name), text);

test("--help prints the usage and --version the version, on stdout with exit code 0, whatever else is given", () => {
  for (const argv of [["--help"], ["-h", "a.md"], ["--json", "--help"]]) {
    const r = cli(argv);
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, `${USAGE}\n`, ""]);
  }
  const r = cli(["-v"]);
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, `${require("../package.json").version}\n`, ""]);
});

test("a wrong flag exits with 2, its line first and the usage after it; what is wrong with a file is that one line, and as JSON on stdout where it was asked for", () => {
  const flag = cli(["a.md", "--shape", "16:9"]);
  assert.deepEqual([flag.status, flag.stdout, flag.stderr], [2, "", `easycarouselkit: --shape takes 4:5, 1:1 or 9:16, not 16:9\n\n${USAGE}\n`]);
  const none = cli(["no-outline.md", "--json"]);
  assert.deepEqual([none.status, none.stderr], [2, `easycarouselkit: ${noFile("no-outline.md")}\n`]);
  assert.deepEqual(JSON.parse(none.stdout), { ok: false, error: noFile("no-outline.md") });
});

test("an outline's file is refused where it is a folder, a link, longer than 64 KiB or no UTF-8, and nothing is left in the folder", () => {
  fs.mkdirSync(path.join(dir, "folder"));
  write("long.md", `# ${"a".repeat(65535)}`);
  write("latin.md", Buffer.from("# Caf\xe9", "latin1"));
  write("real.md", "# One");
  const names = [["folder", /^easycarouselkit: Cannot read folder: it is a folder\n$/], ["long.md", /^easycarouselkit: Cannot read long\.md: it holds 64 KiB, and an outline may hold 64 KiB\n$|^easycarouselkit: Cannot read long\.md: it holds 65,537 bytes, and an outline may hold /], ["latin.md", /^easycarouselkit: Cannot read latin\.md: .*UTF-8/]];
  if (process.platform !== "win32") {
    fs.symlinkSync("real.md", path.join(dir, "link.md"));
    names.push(["link.md", /^easycarouselkit: Cannot read link\.md: it is a link; give the file it leads to\n$/]);
  }
  const before = fs.readdirSync(dir).sort();
  for (const [name, expected] of names) {
    const r = cli([name]);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, expected);
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), before);
});

test("a name that would act on a terminal is told with a space or ? in its place, a line break too, and as escapes in the JSON", () => {
  const outline = "no\x1b[2J such\u202e.md";
  const r = withParams({ outline, json: true });
  assert.equal(r.status, 2);
  assert.equal(r.stderr, `easycarouselkit: ${noFile("no [2J such?.md")}\n`);
  assert.doesNotMatch(r.stdout, /[\x1b\u202e]/);
  const flag = withParams({ outline: "a.md", brand: "no\nsuch", shape: "1\n1" });
  assert.equal(flag.stderr, "easycarouselkit: --shape takes 4:5, 1:1 or 9:16, not 1 1\n");
  assert.match(withParams({ outline: "a.md", "w\x1b[2Ja\u202et": 1 }).stderr, /^easycarouselkit: Unknown option: --w \[2Ja\?t; /);
});

test("an outline or a folder named with a shell's words runs nothing", { skip: process.platform === "win32" }, () => {
  const evil = `$(touch ${path.join(dir, "ran")}).md`;
  withParams({ outline: evil });
  withParams({ outline: "# One", out: `; touch ${path.join(dir, "ran")}` });
  assert.equal(fs.existsSync(path.join(dir, "ran")), false);
});
