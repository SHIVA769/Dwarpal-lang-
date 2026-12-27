import { existsSync, readFileSync, realpathSync } from "node:fs";
import * as path from "node:path";
import { parse } from "./parser.js";
import type { Program, FunctionDecl, ImportDecl } from "./parser.js";

export function loadProgram(entry: string): Program {
  const entryFile = realpathSync(path.resolve(entry));
  const root = path.dirname(entryFile);
  const functions: FunctionDecl[] = [];
  const imports: ImportDecl[] = [];
  const loaded = new Set<string>();
  const loading: string[] = [];

  const rel = (f: string) => path.relative(root, f) || path.basename(f);

  const resolveImport = (importer: string, imp: ImportDecl): string => {
    const where = `${rel(importer)}, line ${imp.line}`;
    if (!imp.from.startsWith("./") && !imp.from.startsWith("../")) {
      throw new Error(`${where}: imports must start with ./ or ../`);
    }
    if (!imp.from.endsWith(".my")) {
      throw new Error(`${where}: only .my files can be imported`);
    }
    const target = path.resolve(path.dirname(importer), imp.from);
    if (!target.startsWith(root + path.sep)) {
      throw new Error(`${where}: '${imp.from}' is outside the project folder`);
    }
    if (!existsSync(target)) {
      throw new Error(`${where}: file not found: ${imp.from}`);
    }
    const real = realpathSync(target);
    if (!real.startsWith(root + path.sep)) {
      throw new Error(`${where}: '${imp.from}' is outside the project folder`);
    }
    return real;
  };

  const load = (file: string): void => {
    if (loading.includes(file)) {
      const chain = [...loading, file].map(rel).join(" -> ");
      throw new Error(`Import cycle: ${chain}`);
    }
    if (loaded.has(file)) return;
    loading.push(file);

    let program: Program;
    try {
      program = parse(readFileSync(file, "utf8"));
    } catch (e) {
      throw new Error(`${rel(file)}: ${(e as Error).message}`);
    }

    for (const imp of program.imports) {
      const target = resolveImport(file, imp);
      imports.push({ ...imp, file, from: target });
      load(target);
    }
    for (const f of program.functions) functions.push({ ...f, file });

    loading.pop();
    loaded.add(file);
  };

  load(entryFile);

  for (const imp of imports) {
    const defined = functions.filter((f) => f.file === imp.from).map((f) => f.name);
    for (const name of imp.names) {
      if (!defined.includes(name)) {
        throw new Error(`${rel(imp.file!)}, line ${imp.line}: '${name}' is not defined in ${rel(imp.from)}`);
      }
    }
  }

  return { imports, functions };
}