import { loadProgram } from "./loader.js";
import { check } from "./checker.js";
import { generate } from "./codegen.js";
import * as rt from "./runtime.js";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm start -- examples/hello.my");
  process.exit(1);
}

try {
  const program = loadProgram(file);
  check(program);
  const js = generate(program);
  if (process.argv.includes("--show")) console.log(js);
  new Function("rt", js)(rt);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}