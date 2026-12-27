import type { Program, FunctionDecl, Stmt, Expr } from "./parser.js";

function expr(e: Expr): string {
  switch (e.type) {
    case "Number":
      return String(e.value);
    case "String":
      return JSON.stringify(e.value);
    case "Bool":
      return String(e.value);
    case "Identifier":
      return e.name;
    case "Binary": {
      const op = e.op === "==" ? "===" : e.op === "!=" ? "!==" : e.op;
      return `(${expr(e.left)} ${op} ${expr(e.right)})`;
    }
    case "Call":
      return `${expr(e.callee)}(${e.args.map(expr).join(", ")})`;
    case "Member":
      return `${expr(e.object)}.${e.property}`;
  }
}

function block(list: Stmt[]): string {
  return list.map(stmt).join("\n");
}

function stmt(s: Stmt): string {
  switch (s.type) {
    case "Return":
      return `return ${s.value ? expr(s.value) : ""};`;
    case "Let":
      return `${s.isConst ? "const" : "let"} ${s.name} = ${expr(s.value)};`;
    case "Assign":
      return `${s.name} = ${expr(s.value)};`;
    case "ExprStmt":
      return `${expr(s.expr)};`;
    case "If":
      return `if (${expr(s.test)}) {\n${block(s.then)}\n} else {\n${block(s.otherwise)}\n}`;
    case "While":
      return `while (${expr(s.test)}) {\n${block(s.body)}\n}`;
  }
}

function fn(f: FunctionDecl): string {
  const perms = JSON.stringify(f.permissions);
  const body = block(f.body);
  return [
    `function ${f.name}(${f.params.join(", ")}) {`,
    `  rt.enter(${perms});`,
    `  try {`,
    body,
    `  } finally {`,
    `    rt.leave();`,
    `  }`,
    `}`,
  ].join("\n");
}

export function generate(p: Program): string {
  const header = "const { readFile, writeFile, fetch, getEnv, print } = rt.builtins;";
  const hasMain = p.functions.some((f) => f.name === "main");
  return [header, ...p.functions.map(fn), hasMain ? "main();" : ""].join("\n\n");
}