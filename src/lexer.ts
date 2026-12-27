export type TokenType = "keyword" | "identifier" | "number" | "string" | "punct" | "eof";

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
}

const KEYWORDS = new Set([
  "function", "const", "let", "return", "if", "else", "while",
  "true", "false", "permits", "none", "fs", "net", "env",
]);

const TWO_CHAR = ["==", "!=", "<=", ">=", "&&", "||", "=>"];
const ONE_CHAR = "+-*/%=<>!(){}[],;.:";

export function lex(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = (): string => {
    const c = src[i++];
    if (c === "\n") { line++; col = 1; } else { col++; }
    return c;
  };

  const add = (type: TokenType, value: string, l: number, c: number) => {
    tokens.push({ type, value, line: l, col: c });
  };

  while (i < src.length) {
    const ch = src[i];

    if (/\s/.test(ch)) { advance(); continue; }

    if (ch === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") advance();
      continue;
    }

    const l = line;
    const c = col;

    if (/[0-9]/.test(ch)) {
      let v = "";
      while (i < src.length && /[0-9.]/.test(src[i])) v += advance();
      add("number", v, l, c);
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      let v = "";
      while (i < src.length && /[A-Za-z0-9_$]/.test(src[i])) v += advance();
      add(KEYWORDS.has(v) ? "keyword" : "identifier", v, l, c);
      continue;
    }

    if (ch === '"') {
      advance();
      let v = "";
      while (i < src.length && src[i] !== '"') {
        if (src[i] === "\n") throw new Error(`Line ${l}, col ${c}: unterminated string`);
        v += advance();
      }
      if (i >= src.length) throw new Error(`Line ${l}, col ${c}: unterminated string`);
      advance();
      add("string", v, l, c);
      continue;
    }

    const two = src.slice(i, i + 2);
    if (TWO_CHAR.includes(two)) {
      advance(); advance();
      add("punct", two, l, c);
      continue;
    }

    if (ONE_CHAR.includes(ch)) {
      advance();
      add("punct", ch, l, c);
      continue;
    }

    throw new Error(`Line ${l}, col ${c}: unexpected character '${ch}'`);
  }

  add("eof", "", line, col);
  return tokens;
}