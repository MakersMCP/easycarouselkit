"use strict";

// The kit as a program or a person starts it: what it prints and where, its exit
// code, and that nothing is left behind.

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { dir, CLI, cli, withParams } = require("./helpers");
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

// The kit on a Windows that cannot reach a share, and an outline whose picture is not there,
// which ends a run before its folder is made.
const NO_SHARE = path.join(__dirname, "fixtures", "no-share.js");
const withoutShare = (argv, options = {}) =>
  spawnSync(process.execPath, ["--require", NO_SHARE, CLI, ...argv], { cwd: dir, encoding: "utf8", timeout: 120000, ...options });
const NO_LAMP = "# One\n\n![A lamp](no-lamp.png)\n";

test("what lies on a share that Windows cannot reach, or below a file, is told as what is not there, whichever option names it", () => {
  const at = "//nas.example/work/x";
  fs.mkdirSync(path.join(dir, "of-share"));
  write("of-share/brand", "a file");
  // Elsewhere the way up from the share ends in a folder that is there.
  const noDrive = process.platform === "win32" ? `Cannot write to ${at}: the drive or share is not there` : "";
  for (const [params, words] of [
    [{ outline: `${at}.md` }, `There is no file "${at}.md". `],
    [{ outline: NO_LAMP, brand: at }, `There is no brand folder ${at}; `],
    [{ outline: NO_LAMP, brand: "of-share" }, "of-share holds no brand.json and no _brand.yml; "],
    [{ outline: NO_LAMP, fonts: at }, `There is no font folder ${at}; `],
    [{ outline: NO_LAMP, logo: at }, `Cannot read ${at}: `],
    [{ outline: NO_LAMP, pictures: [at] }, `There is no folder and no file ${at} to take pictures from`],
    [{ carousel: at }, `There is no earlier carousel ${at}; `],
    [{ outline: NO_LAMP, out: at }, noDrive],
  ]) {
    const r = withoutShare(["--params", "-"], { input: JSON.stringify(params) });
    assert.equal(r.status, 2, r.stderr);
    assert.ok(r.stderr.includes(words), r.stderr);
    assert.doesNotMatch(r.stderr, /unknown error/);
  }
});

test("a folder this user may not look into is told in the kit's words, whichever option names what lies in it", (t) => {
  if (process.platform === "win32" || process.getuid() === 0) return t.skip("no folder can be made here that this user may not look into");
  const shut = path.join(dir, "shut");
  fs.mkdirSync(shut);
  fs.chmodSync(shut, 0);
  try {
    for (const [params, at] of [
      [{ outline: NO_LAMP, brand: "shut/brand" }, "shut/brand"],
      [{ outline: NO_LAMP, fonts: "shut/fonts" }, "shut/fonts"],
      [{ carousel: "shut/posts" }, "shut/posts"],
      [{ carousel: "shut" }, "shut/carousel.json"],
      [{ outline: NO_LAMP, out: "shut/new" }, "shut/new"],
    ]) {
      const r = withParams(params);
      assert.equal(r.status, 2, r.stderr);
      assert.match(r.stderr, new RegExp(`Cannot look at \\S*${at}: permission denied`));
    }
  } finally {
    fs.chmodSync(shut, 0o700);
  }
});

test("a file or a folder is told without the password of an address given for it, also where Windows looks for its host", () => {
  const shares = ["//ada:PLANTED@files.example/x", "\\\\ada:PLANTED@files.example\\x", "//ada:a/PLANTED@files.example/x"];
  for (const typed of [...shares, "https://ada:PLANTED@files.example/x"]) {
    const options = ["--brand", "--fonts", "--logo", "--pictures", "--out"].map((name) => [NO_LAMP, name, typed]);
    const calls = [[`${typed}.md`], [typed, "b.md"], [`--picture=${typed}`], ["--carousel", typed], ["--carousel", `${typed}.pdf`]];
    for (const argv of [...calls, ...options]) for (const SHARE_ANSWERS of ["UNKNOWN", "EPERM"]) {
      const r = withoutShare([...argv, "--json"], { env: { ...process.env, SHARE_ANSWERS } });
      assert.equal(r.status, 2, r.stderr);
      assert.doesNotMatch(r.stderr + r.stdout, /PLANTED/, argv.join(" "));
    }
  }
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
