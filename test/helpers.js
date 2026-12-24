"use strict";

// A temporary folder that goes once a file's tests have run, and what runs the
// kit as a person or a program does.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ownMs } = require("./fixtures/plain-pass");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "easycarouselkit-test-"));
process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));

const CLI = path.resolve(__dirname, "../skills/easycarouselkit/scripts/easycarouselkit.js");
const LIB = path.join(path.dirname(CLI), "lib");

// Why no test may start a browser here, or false: said by a job that has none on
// purpose, test.yml's no-chrome. A test that starts one is skipped by it:
// test("...", { skip: WITHOUT_CHROME }, ...). Never "", as node:test takes that for a
// skip too: the test runs, is counted as skipped, and its failure fails nothing.
const WITHOUT_CHROME = String(process.env.EASYCAROUSELKIT_TESTS_WITHOUT_CHROME || "").trim() || false;

// The kit run to its end in `dir`, with flags or with an object of parameters.
const cli = (argv, options = {}) => spawnSync(process.execPath, [CLI, ...argv], { cwd: dir, encoding: "utf8", timeout: 120000, ...options });
const withParams = (params, options = {}) => cli(["--params", "-"], { ...options, input: typeof params === "string" ? params : JSON.stringify(params) });

// Runs a program with stdout or stderr on a pipe of one page that is full
// before it starts, sends it SIGTERM once a file is there when one is
// named, and reads that pipe only a second later, or the seconds FULL_WAIT
// gives, slowly: what came after the filler, and how the program ended.
const FULL = `
import fcntl, json, os, signal, subprocess, sys, time
which, mark = sys.argv[1], sys.argv[2]
r, w = os.pipe()
fcntl.fcntl(w, fcntl.F_SETPIPE_SZ, 4096)
size = fcntl.fcntl(w, fcntl.F_GETPIPE_SZ)
os.write(w, b"f" * size)
child = subprocess.Popen(sys.argv[3:], stdin=subprocess.DEVNULL, stdout=w if which == "stdout" else subprocess.DEVNULL, stderr=w if which == "stderr" else subprocess.DEVNULL)
os.close(w)
if mark != "-":
    for _ in range(18000):
        if os.path.exists(mark):
            break
        time.sleep(0.01)
    child.send_signal(signal.SIGTERM)
time.sleep(float(os.environ.get("FULL_WAIT", "1")))
out = b""
while True:
    chunk = os.read(r, 256)
    if not chunk:
        break
    out += chunk
    time.sleep(0.002)
child.wait()
sys.stdout.write(json.dumps({"code": child.returncode, "filler": out[:size] == b"f" * size, "after": out[size:].decode("utf8", "replace")}))
`;

// Whether `work`, done in this thread alone, takes less than `most` milliseconds of the thread's
// own time in one of three tries. A computer that is full with other work, or short of memory, can
// hold up any one of them for seconds: .3 s of work took 14 on the clock once.
const inTime = (most, work) => [1, 2, 3].some(() => {
  const began = ownMs();
  work();
  return ownMs() - began < most;
});

module.exports = { dir, CLI, LIB, WITHOUT_CHROME, cli, withParams, FULL, inTime };
