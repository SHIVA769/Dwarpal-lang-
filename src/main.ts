import { realpathSync } from "node:fs";
import { loadProgram } from "./loader.js";
import { check } from "./checker.js";
import { generate } from "./codegen.js";
import { approve } from "./packages.js";
import * as rt from "./runtime.js";

const args = process.argv.slice(2);

try {
  if (args[0] === "approve") {
    approve(realpathSync(args[1]), args[2], args.includes("--yes"));
  } else if (!args[0]) {
    throw new Error("Usage: npm start -- examples/hello.my");
  } else {
    const program = loadProgram(args[0]);
    check(program);
    const js = generate(program);
    if (args.includes("--show")) console.log(js);
    new Function("rt", js)(rt);
  }
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}