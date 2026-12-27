import { existsSync, readFileSync, realpathSync } from "node:fs";
import * as path from "node:path";
import { parse } from "./parser.js";
import type { Program, FunctionDecl, ImportDecl, Permission } from "./parser.js";
import { openPackage } from "./packages.js";

const text = (p: Permission) =>
  p.kind + (p.action ? "." + p.action : "") + (p.target ? ":" + p.target : "");

type Source = { file: string; base: string; allowed?: string[] };

export function loadProgram(entry: string): Program {
  const entryFile = realpathSync(path.resolve(entry));
  const root = path.dirname(entryFile);
  const packagesDir = path.join(root, "packages") + path.sep;
  const functions: FunctionDecl[] = [];
  const imports: ImportDecl[] = [];
  const loaded = new Set<string>();
  const loading: string[] = [];
  const rel = (f: string) => path.relative(root, f) || path.basename(f);

  const resolveImport = (from: Source, imp: ImportDecl): Source => {
    const where = `${rel(from.file)}, line ${imp.line}`;
    const inside = (f: string) => f.startsWith(from.base + path.sep);

    if (imp.from.startsWith("pkg:")) {
      if (from.allowed) throw new Error(`${where}: a package cannot import another package yet`);
      const info = openPackage(root, imp.from.slice(4));
      const file = path.join(info.dir, "index.my");
      if (!existsSync(file)) throw new Error(`${where}: package has no index.my`);
      return { file: realpathSync(file), base: info.dir, allowed: info.permissions };
    }
    if (!imp.from.startsWith("./") && !imp.from.startsWith("../")) {
      throw new Error(`${where}: imports must start with ./ or ../ or pkg:`);
    }
    if (!imp.from.endsWith(".my")) throw new Error(`${where}: only .my files can be imported`);
    const target = path.resolve(path.dirname(from.file), imp.from);
    if (!inside(target)) throw new Error(`${where}: '${imp.from}' is outside the project folder`);
    if (!existsSync(target)) throw new Error(`${where}: file not found: ${imp.from}`);
    const file = realpathSync(target);
    if (!inside(file)) throw new Error(`${where}: '${imp.from}' is outside the project folder`);
    if (!from.allowed && file.toLowerCase().startsWith(packagesDir.toLowerCase())) {
      throw new Error(`${where}: use "pkg:name" to import a package`);
    }
    return { ...from, file };
  };

  const load = (source: Source): void => {
    const { file, allowed } = source;
    if (loading.includes(file)) {
      throw new Error(`Import cycle: ${[...loading, file].map(rel).join(" -> ")}`);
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
      const target = resolveImport(source, imp);
      imports.push({ ...imp, file, from: target.file });
      load(target);
    }
    for (const f of program.functions) {
      const extra = allowed && f.permissions.map(text).find((p) => !allowed.includes(p));
      if (extra) throw new Error(`${rel(file)}: '${f.name}' uses ${extra}, which is not in dwarpal.json`);
      functions.push({ ...f, file });
    }

    loading.pop();
    loaded.add(file);
  };

  load({ file: entryFile, base: root });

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