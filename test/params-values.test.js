"use strict";

// The values the parameters give: which members and types are refused and in
// which words, and how much of a long value a refusal reads and shows.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { spawnSync } = require("node:child_process");
const { dir, CLI } = require("./helpers");
const { first, kit, runParams, HOW, KNOWN, noFile } = require("./params-kit");
const { readObject, build } = require("../skills/easycarouselkit/scripts/easycarouselkit");
const { cut, cutJson } = require("../skills/easycarouselkit/scripts/lib/params");

test("a refusal's example run comes as the parameters' object after a run with the parameters, and as a command line after one with flags (D4)", () => {
  const said = "Give the outline, a file or the text itself, or --carousel with an earlier carousel, for example: ";
  const p = runParams({ shape: "1:1" });
  assert.deepEqual([p.status, p.stderr], [2, `easycarouselkit: ${said}{"outline": "slides.md", "brand": "easybrandkit-acme"}\n`]);
  // The object it gives is JSON of members the parameters take.
  assert.deepEqual(build(readObject(JSON.parse('{"outline": "slides.md", "brand": "easybrandkit-acme"}'))).outline, { file: "slides.md" });
  const f = kit(["--shape", "1:1"]);
  assert.equal(f.status, 2, f.stderr);
  assert.equal(first(f.stderr), `easycarouselkit: ${said}easycarouselkit slides.md --brand easybrandkit-acme`);
});

test("the parameters refuse with exit 2, in a flag's words and on one line, what no command line gives: no JSON, no object, a member no option has, help and version, a value of another type, a NUL, and with json true that error goes to stdout as JSON too", () => {
  for (const [input, said] of [
    ["nope", `What --params - read on stdin is not JSON: ${HOW}`],
    ["", `--params - read nothing on stdin: ${HOW}`],
    ["[1]", `What --params - read on stdin holds a list, not one JSON object: ${HOW}`],
    ["null", `What --params - read on stdin holds null, not one JSON object: ${HOW}`],
    ["5", `What --params - read on stdin holds a number, not one JSON object: ${HOW}`],
    ['"slides.md"', `What --params - read on stdin holds a string, not one JSON object: ${HOW}`],
    [{ outline: "a.md", wat: 1 }, `Unknown option: --wat${KNOWN}`],
    ['{"outline": "a.md", "__proto__": {"out": "/tmp/x"}}', `Unknown option: --__proto__${KNOWN}`],
    [{ outline: "a.md", constructor: "x" }, `Unknown option: --constructor${KNOWN}`],
    [{ outline: "a.md", toString: "x" }, `Unknown option: --toString${KNOWN}`],
    [{ outline: "a.md", "--shape": "1:1" }, "Unknown option: --shape; the parameters name each option by its flag without the two dashes"],
    [{ outline: "a.md", "le\nvel\u202e": 1 }, `Unknown option: --le vel?${KNOWN}`],
    [{ help: true }, "--help is not an option of the parameters; see easycarouselkit --help"],
    [{ version: false }, "--version is not an option of the parameters; see easycarouselkit --version"],
    [{ outline: "a.md", shape: true }, "--shape takes a text, not true"],
    [{ outline: "a.md", out: { dir: "x" } }, '--out takes a text, not {"dir":"x"}'],
    [{ outline: "a.md", sign: 5 }, "--sign takes a text, not 5"],
    [{ outline: "a.md", theme: null }, "--theme takes a text, not null"],
    [{ outline: "a.md", for: [] }, "--for takes a text or a list of texts, not []"],
    [{ outline: "a.md", for: ["x", 5] }, '--for takes a text or a list of texts, not ["x",5]'],
    [{ outline: "a.md", pictures: { a: 1 } }, '--pictures takes a text or a list of texts, not {"a":1}'],
    [{ outline: "a.md", json: 1 }, "--json takes true or false, not 1"],
    [{ outline: 5 }, "outline takes a text, not 5"],
    [{ outline: ["a.md"] }, 'outline takes a text, not ["a.md"]'],
    [{ outline: "a\u0000b.md" }, "outline holds a NUL character, which no file's name and no words hold"],
    [{ outline: "a.md", pictures: ["x", "y\u0000"] }, "--pictures holds a NUL character, which no file's name and no words hold"],
    [{ outline: "a.md", brand: "" }, "--brand needs a value"],
    [{ outline: "" }, "outline needs a value"],
  ]) {
    const r = runParams(input);
    assert.equal(r.status, 2, `${JSON.stringify(input)}: ${r.stderr}`);
    // The line alone: no usage of the flags after it, which no program or
    // assistant that wrote the parameters reads.
    assert.equal(r.stderr, `easycarouselkit: ${said}\n`);
    assert.equal(r.stdout, "");
  }
  // json true sends the error to stdout as JSON, as --json does a flag's.
  for (const [params, error] of [[{ outline: "a.md", shape: 1, json: true }, "--shape takes a text, not 1"], [{ json: true, outline: "a.md", shape: "3:2" }, "--shape takes 4:5, 1:1 or 9:16, not 3:2"]]) {
    const r = runParams(params);
    assert.equal(r.status, 2, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), { ok: false, error });
    assert.equal(r.stderr, `easycarouselkit: ${error}\n`);
  }
});

const A = "a".repeat(100);

test("a value of 60 MB that a refusal shows is cut before it is split into characters: the outline, a member's name, a place, a sign, a color, a list that holds an object and a folder are each refused with exit 2 and their head within a heap of 256 MB", () => {
  const big = "a".repeat(60 * 1000 * 1000);
  const file = path.join(dir, "huge-params.json");
  try {
    for (const [text, said] of [
      [JSON.stringify({ outline: `# ${big}` }), "The outline holds 60,000,002 bytes, and 65,536 are the most"],
      [`{${JSON.stringify(big)}: 1}`, `Unknown option: --${A}...${KNOWN}`],
      [JSON.stringify({ outline: "a.md", for: big }), "--for takes instagram, linkedin, tiktok, x, threads, facebook or bluesky, several with commas, and was given more than the 1024 bytes a list of them takes"],
      [JSON.stringify({ outline: "a.md", sign: big }), `--sign is 60,000,000 characters long, more than any value of it has: ${"a".repeat(60)}...`],
      [JSON.stringify({ outline: "a.md", pictures: ["x", { x: big }] }), `--pictures takes a text or a list of texts, not ["x",{"x":"${"a".repeat(49)}...`],
      [JSON.stringify({ outline: "a.md", out: big }), null],
    ]) {
      fs.writeFileSync(file, text);
      const r = spawnSync(process.execPath, ["--max-old-space-size=256", CLI, "--params", file], { cwd: dir, encoding: "utf8", timeout: 120000, killSignal: "SIGKILL" });
      assert.equal(r.signal, null, said);
      assert.equal(r.status, 2, `${said}\n${r.stderr.slice(0, 600)}`);
      if (said === null) assert.match(r.stderr, new RegExp(`^easycarouselkit: --out takes a folder whose whole path is at most \\d+ bytes, .* as this one has 60000000: ${A}\\.\\.\\.\n$`));
      else assert.equal(r.stderr, `easycarouselkit: ${said}\n`);
    }
  } finally {
    fs.rmSync(file, { force: true });
  }
});

// A list or an object that counts how many of its members are read.
function counted(target) {
  let reads = 0;
  const proxy = new Proxy(target, {
    get(t, key, receiver) {
      if (key !== "length" && Object.hasOwn(t, key)) reads++;
      return Reflect.get(t, key, receiver);
    },
  });
  return [proxy, () => reads];
}

test("a refusal reads only the head of the value it shows: no list of all its characters, no JSON text of all of it, no pattern and no lower case past its bound, and no member of a list or an object past what the message shows", () => {
  const big = "a".repeat(4 * 1048576);
  // The longest of each while the kit read each object and refused it. A
  // pattern's test and its use by a string's methods go through its exec.
  const longest = { from: 0, json: 0, pattern: 0, lower: 0 };
  const { from } = Array;
  const { stringify } = JSON;
  const { exec } = RegExp.prototype;
  const { toLowerCase } = String.prototype;
  Array.from = function (...args) {
    const made = from.apply(this, args);
    longest.from = Math.max(longest.from, made.length);
    return made;
  };
  JSON.stringify = function (...args) {
    const text = stringify.apply(this, args);
    longest.json = Math.max(longest.json, typeof text === "string" ? text.length : 0);
    return text;
  };
  RegExp.prototype.exec = function (text) {
    longest.pattern = Math.max(longest.pattern, String(text).length);
    return exec.call(this, text);
  };
  String.prototype.toLowerCase = function () {
    longest.lower = Math.max(longest.lower, this.length);
    return toLowerCase.call(this);
  };
  const objects = [
    { outline: big },
    { outline: `# ${big}` },
    { [big]: 1 },
    { [`-${big}`]: 1 },
    { outline: { [big]: 1 } },
    { outline: "a.md", pictures: ["x", { x: big }] },
    { outline: "a.md", pictures: [big] },
    ...["for", "shape", "theme", "color", "ground", "ink", "logo", "font", "sign", "lang", "pdf", "brand", "fonts", "carousel", "out"].map((name) => ({ outline: "a.md", [name]: big })),
  ];
  const said = [];
  try {
    for (const object of objects) {
      try {
        build(readObject(object));
        said.push(null);
      } catch (err) {
        said.push(err.message);
      }
    }
  } finally {
    Array.from = from;
    JSON.stringify = stringify;
    RegExp.prototype.exec = exec;
    String.prototype.toLowerCase = toLowerCase;
  }
  for (const [at, words] of said.entries()) assert.ok(words !== null && words.length < 700, `${Object.keys(objects[at])[1] || "outline"}: ${words}`);
  for (const [what, n] of Object.entries(longest)) assert.ok(n <= 4096, `${what}: ${n} characters`);
  // A list and an object of many members: the members past the message's
  // head are never read.
  const [list, listReads] = counted(new Array(1000000).fill(1));
  assert.equal(cutJson(list, 60), `[${"1,".repeat(29)}1...`);
  assert.ok(listReads() < 100, `${listReads()} items read`);
  const members = Object.fromEntries(Array.from({ length: 100000 }, (_, i) => [`k${i}`, 1]));
  const [object, objectReads] = counted(members);
  assert.equal(cutJson(object, 60), cut(JSON.stringify(members), 60));
  assert.ok(objectReads() < 100, `${objectReads()} members read`);
});

test("what a refusal shows of a value is what JSON.stringify writes of it and what a split into characters gives of a text, cut at the same character", () => {
  // Cut as it was, from the whole value.
  const wholeCut = (value, most) => {
    const chars = Array.from(String(value));
    return chars.length > most ? `${chars.slice(0, most).join("")}...` : chars.join("");
  };
  const smile = "\u{1f600}";
  const texts = ["", "a", "ab", "a".repeat(250), smile.repeat(250), `a${smile.repeat(250)}`, `${"a".repeat(201)}${smile}`, `${smile.repeat(101)}\ud800`, "\ud800".repeat(300), "\udc00a".repeat(150), `x\u0001"\\\n${smile}`.repeat(60)];
  const values = [...texts, null, true, false, [], {}, [1, -0, Infinity, NaN, 1e21, 0.1], ...texts.map((t) => [t, t]), ...texts.map((t) => ({ [t]: t, b: [t] })), JSON.parse('{"__proto__": [1], "b": {"c": "d"}, "toJSON": "x"}'), JSON.parse('{"b": 1, "2": 2, "a": 3, "1": 4}'), JSON.parse(`${"[".repeat(400)}${"]".repeat(400)}`), JSON.parse(`${'{"a":'.repeat(300)}1${"}".repeat(300)}`), [[smile.repeat(200)], { [smile.repeat(200)]: 1 }]];
  for (const most of [1, 2, 3, 7, 60, 100]) {
    for (const text of texts) assert.equal(cut(text, most), wholeCut(text, most), `cut ${JSON.stringify(text).slice(0, 40)} at ${most}`);
    for (const value of values) assert.equal(cutJson(value, most), wholeCut(JSON.stringify(value), most), `cutJson ${JSON.stringify(value).slice(0, 40)} at ${most}`);
  }
});

test("every value the parameters give is a value, never an option: an outline named -slides.md, --help, -h or --out=/tmp/x, and an --out or a --sign that reads like one", () => {
  for (const name of ["-slides.md", "--help", "-h", "-v", "--out=/tmp/x", "--", "-", "--params"]) {
    const r = runParams({ outline: name, json: true });
    assert.equal(r.status, 2, `${name}: ${r.stderr}`);
    assert.deepEqual(JSON.parse(r.stdout), { ok: false, error: noFile(name) });
    assert.deepEqual(build(readObject({ outline: name })).outline, { file: name });
  }
  for (const value of ["--help", "-h", "--json"]) {
    assert.equal(build(readObject({ outline: "a.md", out: value })).out, value);
    assert.equal(build(readObject({ outline: "a.md", sign: value })).given.sign, value);
  }
});

test("a sign with a stroke that a --sign writes as two characters is the one that it is too", () => {
  assert.equal(build(readObject({ outline: "a.md", sign: "@a =\u0338 b" })).given.sign, "@a ≠ b");
});
