import * as path from "node:path";
import type { Program, Expr, Stmt, FunctionDecl, Permission } from "./parser.js";

type Kind = "builtin" | "function" | "let" | "const" | "param";
type Scope = Map<string, Kind>;

const BUILTINS = ["print", "readFile", "writeFile", "fetch", "getEnv"];

const RESERVED = new Set([
  "rt", "arguments", "eval", "await", "async", "break", "case", "catch", "class",
  "continue", "debugger", "default", "delete", "do", "enum", "export", "extends",
  "finally", "for", "import", "in", "instanceof", "new", "null", "super", "switch",
  "this", "throw", "try", "typeof", "var", "void", "while", "with", "yield",
  "static", "implements", "interface", "package", "private", "protected",
  "public", "undefined", "NaN", "Infinity",
]);

const SAFE_PROPS = new Set(["length", "trim", "toUpperCase", "toLowerCase"]);

function covers(have: Permission, need: Permission): boolean {
  if (have.kind !== need.kind) return false;
  if (have.action && have.action !== need.action) return false;
  if (!have.target) return true;
  if (!need.target) return false;
  if (have.kind !== "fs") return have.target === need.target;
  const root = path.resolve(have.target);
  const full = path.resolve(need.target);
  return full === root || full.startsWith(root + path.sep);
}

export function check(program: Program): void {
  const builtins: Scope = new Map();
  BUILTINS.forEach((b) => builtins.set(b, "builtin"));

  const functions = new Map<string, FunctionDecl>();
  let current: Permission[] = [];
  let where = "";

  const fail = (line: number, msg: string): never => {
    throw new Error(`Check error in ${where}function at line ${line}: ${msg}`);
  };

  const declare = (name: string, kind: Kind, scope: Scope, line: number) => {
    if (RESERVED.has(name) || name.startsWith("__")) fail(line, `'${name}' is a reserved name`);
    if (scope.has(name)) fail(line, `'${name}' is already declared`);
    scope.set(name, kind);
  };

  // which names each file imported
  const importedBy = new Map<string, Set<string>>();
  for (const imp of program.imports) {
    const key = imp.file ?? "";
    const set = importedBy.get(key) ?? new Set<string>();
    imp.names.forEach((n) => set.add(n));
    importedBy.set(key, set);
  }

  // function names are unique across all files (version 1)
  for (const f of program.functions) {
    where = f.file ? `${path.basename(f.file)}, ` : "";
    if (RESERVED.has(f.name) || f.name.startsWith("__")) fail(f.line, `'${f.name}' is a reserved name`);
    if (builtins.has(f.name) || functions.has(f.name)) fail(f.line, `'${f.name}' is already declared`);
    functions.set(f.name, f);
  }

  const expr = (e: Expr, scope: Scope, line: number): void => {
    switch (e.type) {
      case "Identifier": {
        if (!scope.has(e.name)) fail(line, `unknown name '${e.name}'`);
        const target = functions.get(e.name);
        if (target && !target.permissions.every((n) => current.some((h) => covers(h, n)))) {
          fail(line, `'${e.name}' needs permissions this function does not have`);
        }
        break;
      }
      case "Binary":
        expr(e.left, scope, line);
        expr(e.right, scope, line);
        break;
      case "Call":
        expr(e.callee, scope, line);
        e.args.forEach((a) => expr(a, scope, line));
        break;
      case "Member":
        if (!SAFE_PROPS.has(e.property)) fail(line, `property '${e.property}' is not allowed`);
        expr(e.object, scope, line);
        break;
    }
  };

  const stmts = (list: Stmt[], scope: Scope, line: number): void => {
    for (const s of list) {
      switch (s.type) {
        case "Let":
          expr(s.value, scope, line);
          declare(s.name, s.isConst ? "const" : "let", scope, line);
          break;
        case "Assign": {
          const kind = scope.get(s.name);
          if (!kind) fail(line, `unknown name '${s.name}'`);
          if (kind !== "let" && kind !== "param") fail(line, `cannot assign to '${s.name}'`);
          expr(s.value, scope, line);
          break;
        }
        case "Return":
          if (s.value) expr(s.value, scope, line);
          break;
        case "ExprStmt":
          expr(s.expr, scope, line);
          break;
        case "If":
          expr(s.test, scope, line);
          stmts(s.then, new Map(scope), line);
          stmts(s.otherwise, new Map(scope), line);
          break;
        case "While":
          expr(s.test, scope, line);
          stmts(s.body, new Map(scope), line);
          break;
      }
    }
  };

  const fn = (f: FunctionDecl): void => {
    current = f.permissions;
    where = f.file ? `${path.basename(f.file)}, ` : "";
    const scope: Scope = new Map(builtins);
    for (const g of program.functions) {
      if (g.file === f.file) scope.set(g.name, "function");
    }
    for (const n of importedBy.get(f.file ?? "") ?? []) scope.set(n, "function");
    f.params.forEach((p) => declare(p, "param", scope, f.line));
    stmts(f.body, scope, f.line);
  };

  program.functions.forEach(fn);
}