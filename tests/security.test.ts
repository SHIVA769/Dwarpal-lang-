import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "mylang-"));
let count = 0;

function exec(file: string) {
  return spawnSync(process.execPath, ["--import", "tsx", "src/main.ts", file], {
    encoding: "utf8",
    timeout: 10000,
    env: { ...process.env, MYLANG_MODE: "production", FORCE_COLOR: "0" },
  });
}

function run(code: string) {
  const file = join(dir, `t${count++}.my`);
  writeFileSync(file, code);
  return exec(file);
}

function runFiles(files: Record<string, string>) {
  const d = mkdtempSync(join(tmpdir(), "mylang-multi-"));
  for (const [name, code] of Object.entries(files)) writeFileSync(join(d, name), code);
  return exec(join(d, "main.my"));
}

function works(name: string, code: string, output: RegExp) {
  test(name, () => {
    const r = run(code);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, output);
  });
}

function blocked(name: string, code: string, message: RegExp) {
  test(name, () => {
    const r = run(code);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, message);
  });
}

function worksFiles(name: string, files: Record<string, string>, output: RegExp) {
  test(name, () => {
    const r = runFiles(files);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, output);
  });
}

function blockedFiles(name: string, files: Record<string, string>, message: RegExp) {
  test(name, () => {
    const r = runFiles(files);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, message);
  });
}

// ---- single file ----

works("allowed read",
  'function main() permits fs.read("./data") { print(readFile("./data/notes.txt")); }',
  /hello/);

works("loop counts",
  "function main() permits none { let i = 0; while (i < 3) { print(i); i = i + 1; } }",
  /0\s+1\s+2/);

works("if and else",
  'function main() permits none { let n = 5; if (n > 3) { print("big"); } else { print("small"); } }',
  /big/);

blocked("unknown name",
  "function main() permits none { print(process); }",
  /unknown name 'process'/);

blocked("constructor trick",
  'function main() permits none { const s = "x"; print(s.constructor); }',
  /property 'constructor' is not allowed/);

blocked("borrowed permission",
  'function helper() permits fs.read("./data") { return 1; } function main() permits none { print(helper()); }',
  /needs permissions/);

blocked("file outside folder",
  'function main() permits fs.read("./data") { print(readFile("./package.json")); }',
  /Permission denied/);

blocked("path traversal",
  'function main() permits fs.read("./data") { print(readFile("./data/../package.json")); }',
  /Permission denied/);

blocked("attack inside if",
  'function main() permits none { if (true) { print(readFile("./data/notes.txt")); } }',
  /Permission denied/);

blocked("attack inside loop",
  "function main() permits none { while (true) { print(process); } }",
  /unknown name 'process'/);

blocked("assign to built-in",
  "function main() permits none { readFile = print; }",
  /cannot assign/);

blocked("variable outside its block",
  "function main() permits none { if (true) { let x = 1; } print(x); }",
  /unknown name 'x'/);

// ---- imports ----

worksFiles("import works", {
  "lib.my": "function double(x) permits none { return x * 2; }",
  "main.my": 'import { double } from "./lib.my"; function main() permits none { print(double(21)); }',
}, /42/);

blockedFiles("library needs a permission main does not have", {
  "lib.my": 'function notes() permits fs.read("./data") { return readFile("./data/notes.txt"); }',
  "main.my": 'import { notes } from "./lib.my"; function main() permits none { print(notes()); }',
}, /needs permissions/);

worksFiles("main grants what the library needs", {
  "lib.my": 'function notes() permits fs.read("./data") { return readFile("./data/notes.txt"); }',
  "main.my": 'import { notes } from "./lib.my"; function main() permits fs.read("./data") { print(notes()); }',
}, /hello/);

blockedFiles("name that was not imported", {
  "lib.my": "function double(x) permits none { return x * 2; } function secret() permits none { return 1; }",
  "main.my": 'import { double } from "./lib.my"; function main() permits none { print(secret()); }',
}, /unknown name 'secret'/);

blockedFiles("import of a missing name", {
  "lib.my": "function double(x) permits none { return x * 2; }",
  "main.my": 'import { nope } from "./lib.my"; function main() permits none { print(1); }',
}, /'nope' is not defined/);

blockedFiles("import from outside the project folder", {
  "main.my": 'import { x } from "../evil.my"; function main() permits none { print(1); }',
}, /outside the project folder/);

blockedFiles("import cycle", {
  "a.my": 'import { fb } from "./b.my"; function fa() permits none { return 1; }',
  "b.my": 'import { fa } from "./a.my"; function fb() permits none { return 2; }',
  "main.my": 'import { fa } from "./a.my"; function main() permits none { print(fa()); }',
}, /Import cycle/);