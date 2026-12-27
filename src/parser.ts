import { lex } from "./lexer.js";

export interface Permission {
  kind: "fs" | "net" | "env";
  action?: string;
  target?: string;
}

export type Expr =
  | { type: "Number"; value: number }
  | { type: "String"; value: string }
  | { type: "Bool"; value: boolean }
  | { type: "Identifier"; name: string }
  | { type: "Binary"; op: string; left: Expr; right: Expr }
  | { type: "Call"; callee: Expr; args: Expr[] }
  | { type: "Member"; object: Expr; property: string };

export type Stmt =
  | { type: "Return"; value: Expr | null }
  | { type: "Let"; name: string; isConst: boolean; value: Expr }
  | { type: "Assign"; name: string; value: Expr }
  | { type: "If"; test: Expr; then: Stmt[]; otherwise: Stmt[] }
  | { type: "While"; test: Expr; body: Stmt[] }
  | { type: "ExprStmt"; expr: Expr };

export interface FunctionDecl {
  type: "Function";
  name: string;
  params: string[];
  permissions: Permission[];
  body: Stmt[];
  line: number;
  file?: string;
}

export interface ImportDecl {
  names: string[];
  from: string;
  line: number;
  file?: string;
}

export interface Program {
  imports: ImportDecl[];
  functions: FunctionDecl[];
}

const LEVELS = [
  ["||"],
  ["&&"],
  ["==", "!="],
  ["<", ">", "<=", ">="],
  ["+", "-"],
  ["*", "/", "%"],
];

export function parse(src: string): Program {
  const tokens = lex(src);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const fail = (msg: string): never => {
    const t = peek();
    throw new Error(`Line ${t.line}, col ${t.col}: ${msg}`);
  };

  const check = (value: string) =>
    peek().type !== "string" && peek().value === value;

  const eat = (value: string) => {
    if (!check(value)) {
      fail(`expected '${value}' but found '${peek().value || "end of file"}'`);
    }
    return next();
  };

  const ident = (): string => {
    if (peek().type !== "identifier") {
      fail(`expected a name but found '${peek().value || "end of file"}'`);
    }
    return next().value;
  };

  function permission(): Permission {
    const kind = peek().value as Permission["kind"];
    if (kind !== "fs" && kind !== "net" && kind !== "env") {
      fail("expected fs, net or env");
    }
    next();
    const p: Permission = { kind };
    if (check(".")) {
      next();
      p.action = ident();
    }
    if (check("(")) {
      next();
      if (peek().type !== "string") fail("expected a string inside the permission");
      p.target = next().value;
      eat(")");
    }
    return p;
  }

  function permissions(): Permission[] {
    if (!check("permits")) return [];
    next();
    if (check("none")) {
      next();
      return [];
    }
    const list: Permission[] = [];
    do {
      list.push(permission());
    } while (check(",") && next());
    return list;
  }

  function primary(): Expr {
    const t = peek();
    if (t.type === "number") {
      next();
      return { type: "Number", value: parseFloat(t.value) };
    }
    if (t.type === "string") {
      next();
      return { type: "String", value: t.value };
    }
    if (t.type === "keyword" && (t.value === "true" || t.value === "false")) {
      next();
      return { type: "Bool", value: t.value === "true" };
    }
    if (t.type === "identifier") {
      next();
      return { type: "Identifier", name: t.value };
    }
    if (check("(")) {
      next();
      const e = expr();
      eat(")");
      return e;
    }
    return fail(`unexpected '${t.value || "end of file"}'`);
  }

  function call(): Expr {
    let e = primary();
    while (true) {
      if (check("(")) {
        next();
        const args: Expr[] = [];
        if (!check(")")) {
          do {
            args.push(expr());
          } while (check(",") && next());
        }
        eat(")");
        e = { type: "Call", callee: e, args };
      } else if (check(".")) {
        next();
        e = { type: "Member", object: e, property: ident() };
      } else {
        break;
      }
    }
    return e;
  }

  function binary(level: number): Expr {
    if (level === LEVELS.length) return call();
    let left = binary(level + 1);
    while (peek().type === "punct" && LEVELS[level].includes(peek().value)) {
      const op = next().value;
      left = { type: "Binary", op, left, right: binary(level + 1) };
    }
    return left;
  }

  function expr(): Expr {
    return binary(0);
  }

  function block(): Stmt[] {
    eat("{");
    const list: Stmt[] = [];
    while (!check("}")) {
      if (peek().type === "eof") fail("block was never closed with }");
      list.push(statement());
    }
    eat("}");
    return list;
  }

  function ifStatement(): Stmt {
    eat("if");
    eat("(");
    const test = expr();
    eat(")");
    const then = block();
    let otherwise: Stmt[] = [];
    if (check("else")) {
      next();
      otherwise = check("if") ? [ifStatement()] : block();
    }
    return { type: "If", test, then, otherwise };
  }

  function statement(): Stmt {
    if (check("if")) return ifStatement();

    if (check("while")) {
      next();
      eat("(");
      const test = expr();
      eat(")");
      return { type: "While", test, body: block() };
    }

    if (check("return")) {
      next();
      const value = check(";") ? null : expr();
      eat(";");
      return { type: "Return", value };
    }

    if (check("const") || check("let")) {
      const isConst = next().value === "const";
      const name = ident();
      eat("=");
      const value = expr();
      eat(";");
      return { type: "Let", name, isConst, value };
    }

    const after = tokens[pos + 1];
    if (peek().type === "identifier" && after.type === "punct" && after.value === "=") {
      const name = next().value;
      next();
      const value = expr();
      eat(";");
      return { type: "Assign", name, value };
    }

    const e = expr();
    eat(";");
    return { type: "ExprStmt", expr: e };
  }

  function functionDecl(): FunctionDecl {
    const line = eat("function").line;
    const name = ident();
    eat("(");
    const params: string[] = [];
    if (!check(")")) {
      do {
        params.push(ident());
      } while (check(",") && next());
    }
    eat(")");
    const perms = permissions();
    const body = block();
    return { type: "Function", name, params, permissions: perms, body, line };
  }

  const imports: ImportDecl[] = [];
  while (check("import")) {
    const line = next().line;
    eat("{");
    const names: string[] = [];
    do {
      names.push(ident());
    } while (check(",") && next());
    eat("}");
    eat("from");
    if (peek().type !== "string") fail("expected a file path in quotes");
    const from = next().value;
    eat(";");
    imports.push({ names, from, line });
  }

  const functions: FunctionDecl[] = [];
  while (peek().type !== "eof") {
    functions.push(functionDecl());
  }
  return { imports, functions };
}