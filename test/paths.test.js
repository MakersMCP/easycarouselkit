"use strict";

// The paths a run takes (lib/paths.js), held as whole paths from the folder it
// starts in to what leaves room for what it makes or reads in them, and every name in
// them to 255 characters and to what its own disk takes, before any work; and the
// names the kit makes itself, of its default folder and of the copies in source/.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { spawnSync } = require("node:child_process");
const { dir, CLI } = require("./helpers");
const { cut } = require("../skills/easycarouselkit/scripts/lib/params");
const {
  PATH_MOST, MADE_MOST, OUT_ROOM, BOUNDS, slug, defaultName, defaultRefusal, startRefusal, cleanName,
} = require("../skills/easycarouselkit/scripts/lib/paths");

const linux = { skip: process.platform !== "linux" && "the paths here are Linux's" };
const bytes = (text) => Buffer.byteLength(text);

// A path under `from` whose whole path is `most` bytes, of names of at most 200
// bytes with é and 🎬 in them.
function deep(from, most) {
  let at = from;
  for (let need = most - bytes(at); need > 0; need = most - bytes(at)) {
    let take = Math.min(201, need);
    if (need - take > 0 && need - take < 8) take -= 8;
    at = path.join(at, take > 7 ? `é🎬${"x".repeat(take - 7)}` : "x".repeat(take - 1));
  }
  assert.equal(bytes(at), most);
  return at;
}

const call = (more) => ({ outline: null, brand: null, fonts: null, pictures: null, carousel: null, out: null, given: {}, ...more });
const calls = {
  file: [(at) => call({ outline: { file: at } }), "The outline's file"],
  brand: [(brand) => call({ brand }), "--brand"],
  fonts: [(fonts) => call({ fonts }), "--fonts"],
  pictures: [(at) => call({ pictures: ["shots", at] }), "--pictures"],
  carousel: [(carousel) => call({ carousel }), "--carousel"],
  out: [(out) => call({ out }), "--out"],
};

test("each path is taken at its bound and refused one byte past it, as a whole path from the folder the run starts in", linux, () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(BOUNDS).map(([name, { most }]) => [name, most])),
    { file: 4095, brand: 4078, fonts: 4084, pictures: 4095, carousel: 4077, out: PATH_MOST - OUT_ROOM },
  );
  process.chdir(dir);
  for (const [name, [make, label]] of Object.entries(calls)) {
    const { most } = BOUNDS[name];
    const at = deep(dir, most);
    assert.equal(startRefusal(make(at)), "", name);
    assert.equal(startRefusal(make(path.relative(dir, at))), "", name);
    const past = deep(dir, most + 1);
    for (const given of [past, path.relative(dir, past)]) {
      const said = startRefusal(make(given));
      assert.ok(
        said.startsWith(
          `${label} takes ${BOUNDS[name].what} whose whole path is at most ${most} bytes, `,
        ) && said.endsWith(`as this one has ${most + 1}: ${cut(given)}`),
        said,
      );
    }
  }
});

test("through the command line a path past its bound is refused as the parameters are taken, and their file is left as it was", linux, () => {
  // As it is given it is within the bound, and as a whole path it is not.
  const out = path.relative(dir, deep(dir, BOUNDS.out.most + 1));
  const job = path.join(dir, "job.json");
  fs.writeFileSync(job, JSON.stringify({ outline: "# One", out }));
  const r = spawnSync(process.execPath, [CLI, "--params-once", job], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^easycarouselkit: --out takes a folder whose whole path is at most \d+ bytes, .* was left as it was\n$/);
  assert.ok(fs.existsSync(job));
});

test("a run into a folder at its bound makes its deepest file there", linux, () => {
  const folder = require("../skills/easycarouselkit/scripts/lib/folder");
  const at = deep(dir, BOUNDS.out.most);
  const run = folder.begin(folder.choose(at));
  run.write(`source/brand/${"l".repeat(251)}.svg`, "logo");
  run.write("carousel.json", "{}");
  folder.finish(run);
  assert.deepEqual(fs.readdirSync(at).sort(), ["carousel.json", "source"]);
});

test("a name its own disk does not take is told before any work, though 255 characters of it are taken, and no folder is made", linux, (t) => {
  const name = "é".repeat(130);
  const before = fs.readdirSync(dir).sort();
  const run = (params) => spawnSync(
    process.execPath, [CLI, "--params", "-"], { cwd: dir, encoding: "utf8", input: JSON.stringify(params) },
  );
  const takes = (() => {
    try {
      return fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false }) === undefined;
    } catch {
      return false;
    }
  })();
  if (takes) return t.skip("the disk of the temp folder takes a name of 260 bytes");
  for (const params of [{ outline: "# One", out: `new/${name}` }, { outline: name }]) {
    const r = run(params);
    assert.equal(r.status, 2);
    assert.equal(
      r.stderr,
      `easycarouselkit: ${params.out ? "--out" : "The outline's file"} holds a name of 260 bytes, longer than its disk takes; give one with shorter names: ${cut(name)}\n`,
    );
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), before);
});

test("a run started in a folder that is gone is refused in words, and in one too deep for the default folder told so once the words are read", linux, () => {
  const gone = path.join(dir, "gone");
  fs.mkdirSync(gone);
  const r = spawnSync("sh", ["-c", 'rmdir "$PWD" && exec "$0" "$@"', process.execPath, CLI, "# One"], { cwd: gone, encoding: "utf8" });
  assert.equal(r.status, 2, r.stderr);
  assert.match(
    r.stderr, /^easycarouselkit: The folder easycarouselkit was started in is not there any more: run it from one that is there\n/,
  );
  const at = deep(dir, BOUNDS.out.most - "-999".length - bytes("/easycarouselkit-one"));
  fs.mkdirSync(at, { recursive: true });
  process.chdir(at);
  try {
    assert.equal(defaultRefusal("easycarouselkit-one"), "");
    assert.match(
      defaultRefusal("easycarouselkit-once"),
      /^The folder a run makes here by default has a whole path of \d+ bytes, and a run takes one of \d+ at most, .*; give --out a folder with a shorter path: /,
    );
  } finally {
    process.chdir(dir);
  }
});

test("the default folder is named with the first words, in any script, small, without accents on Latin letters, and cut at a word", () => {
  for (const [words, name] of [
    ["What's new in 0.3.2", "what-s-new-in-0-3-2"],
    ["TCP/IP explained", "tcp-ip-explained"],
    ["Café şarkısı, İstanbul", "cafe-sarkisi-istanbul"],
    ["水漏れを見つける", "水漏れを見つける"],
    ["누수 찾기", "누수-찾기"],
    ["पानी की बचत", "पानी-की-बचत"],
    ["../../etc", "etc"],
    ["👋 Hi", "hi"],
    ["One two three four five six seven eight nine ten", "one-two-three-four-five-six-seven-eight"],
    ["a".repeat(50), "a".repeat(40)],
    ["!?", ""],
  ]) assert.equal(slug(words), name.normalize("NFC"), words);
  assert.equal(defaultName("Find the leak"), "easycarouselkit-find-the-leak");
  assert.equal(defaultName("👋"), "easycarouselkit-slides");
});

test("a copy of a given file keeps its name in letters every system takes, gets a number where the name is there, and is never longer than the bound", () => {
  const taken = new Set();
  const names = ["shots/Dash board.PNG", "other/dash-board.png", "Dash Board.png"].map((file) => cleanName(file, { taken }));
  assert.deepEqual(names, ["Dash-board.png", "dash-board-2.png", "Dash-Board-3.png"]);
  assert.equal(cleanName("a.heic", { ending: ".jpg" }), "a.jpg");
  assert.deepEqual(
    ["..", "...", ".png", "con.png", "com1.x.png", "a\u202eb;c.png", "図.png"].map((file) => cleanName(file)),
    ["file", "file", "png", "file-con.png", "file-com1.x.png", "a-b-c.png", "図.png"],
  );
  const long = cleanName(`${"図".repeat(200)}.png`);
  assert.ok(bytes(long) <= MADE_MOST && long.endsWith(".png"), long);
  assert.equal(cleanName("a.b c!"), "a");
});
