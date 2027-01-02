"use strict";

// How a call is taken: both readers, the flags and the parameters, make the
// same call or refuse it in the same words, and nothing in it opens a file.

const assert = require("node:assert/strict");
const test = require("node:test");
const { REFUSALS, TAKEN, DEFAULTS, argvOf } = require("./cases");
const { parse, readArgv, readObject, build, isText, USAGE, VALUED_NAMES } = require("../skills/easycarouselkit/scripts/easycarouselkit");

const fromParams = (object) => build(readObject(object));
const refused = (run) => {
  try {
    return `taken: ${JSON.stringify(run())}`;
  } catch (err) {
    return err.message;
  }
};
const says = (words, expected) => (typeof expected === "string" ? assert.equal(words, expected) : assert.match(words, expected));

test("each wrong call is refused in the kit's words, on one line, the same through the parameters and the flags", () => {
  for (const [params, expected, only] of REFUSALS) {
    const said = refused(() => fromParams(params));
    says(said, expected);
    assert.ok(said.length < 700 && !said.includes("\n"), said);
    if (only) continue;
    // The example is the parameters' object for one and a command for the other.
    const plain = (text) => text.replace(/for example: .*$/, "");
    assert.equal(plain(refused(() => parse(argvOf(params)))), plain(said));
  }
});

test("each right call makes the call the contract names, the same through the parameters and the flags", () => {
  for (const [params, more, only] of TAKEN) {
    const want = { ...DEFAULTS, ...more };
    assert.deepEqual(fromParams(params), want, JSON.stringify(params));
    if (!only) assert.deepEqual(parse(argvOf(params)), want, JSON.stringify(params));
  }
});

test("on the command line a flag takes the next word, --pictures once for each place, the outline is the word that is no option, and what is wrong there alone is said", () => {
  assert.deepEqual(
    parse(["slides.md", "--pictures", "a, b", "--shape", "1:1", "--pictures", "c"]),
    { ...DEFAULTS, outline: { file: "slides.md" }, pictures: ["a, b", "c"], given: { shape: "1:1" } },
  );
  // A text that begins with a list's sign is no option.
  assert.deepEqual(parse(["- one\n- two"]).outline, { text: "- one\n- two" });
  assert.deepEqual(parse(["--sign=--acme", "a.md"]).given, { sign: "--acme" });
  for (const [argv, expected] of [
    [["a.md", "--brand"], "--brand needs a value"],
    [["a.md", "--out="], "--out needs a value"],
    [["a.md", "--brand", "--json"], "--brand needs a value"],
    [["a.md", "b.md"], "Give one outline, and 2 were given: a.md, b.md; put all slides into one file, or quote a text"],
    [["--outline", "a.md"], "Unknown option: --outline"],
    [["-x"], "Unknown option: -x"],
    [["-wat=//ada:word@files.example/x"], "Unknown option: -wat"],
    [["-slides.md"], "Unknown option: -slides.md"],
  ]) assert.equal(refused(() => parse(argv)), expected);
  // Help and version ask nothing more of the call.
  assert.equal(parse(["--help", "a.md", "b.md"]).help, true);
  assert.equal(build(readArgv(["-v"])).version, true);
});

test("an outline with a line break, or that begins as a line of a slide does, is the text itself, and anything else a file's name", () => {
  for (const text of [
    "# One", "## One", "> One", "- One", "* One", "+ One", "• One", "1. One", "12) One", "![a](b.png)", "\ufeff# One", "One\nTwo",
    "One\r\nTwo", "One\u2028Two",
  ]) assert.equal(isText(text), true, text);
  for (const name of [
    "slides.md", "#one.md", "#", "One", "1.md", "1.5 One.md", "123. One.md", "-one.md", " # One", "### One", "!a.md", "a # b",
  ]) assert.equal(isText(name), false, name);
});

test("the usage names every option and no other, and what the parameters take beside them, in lines of 80 characters at most", () => {
  for (const name of VALUED_NAMES) assert.match(USAGE, new RegExp(`^  --${name} <`, "m"));
  const named = new Set([...USAGE.matchAll(/--([a-z][a-z-]*)/g)].map((m) => m[1]));
  assert.deepEqual([...named].filter((name) => !VALUED_NAMES.includes(name)).sort(), ["help", "json", "params", "params-once", "version"]);
  for (const line of USAGE.split("\n")) assert.ok(line.length <= 80, line);
  assert.doesNotMatch(USAGE, /[\u2013\u2014]/);
  // The example of the parameters in it is a call.
  const example = JSON.parse(/\{"outline":[\s\S]*?\]\}/.exec(USAGE)[0].replace(/\n/g, " "));
  assert.deepEqual(
    fromParams(example),
    {
      ...DEFAULTS, outline: { text: "# Find the leak\n\n# 31 litres\nis what a tap loses in a day" }, brand: "easybrandkit-acme",
      given: { for: ["linkedin"] },
    },
  );
});
