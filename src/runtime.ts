import * as fs from "node:fs";
import * as path from "node:path";

export interface Permission {
  kind: "fs" | "net" | "env";
  action?: string;
  target?: string;
}

const stack: Permission[][] = [];
const strict = process.env.MYLANG_MODE === "production";

export function enter(perms: Permission[]): void {
  stack.push(perms);
}

export function leave(): void {
  stack.pop();
}

function current(): Permission[] {
  return stack.length ? stack[stack.length - 1] : [];
}

function allowed(kind: Permission["kind"], action: string | undefined, target: string): boolean {
  return current().some((p) => {
    if (p.kind !== kind) return false;
    if (p.action && action && p.action !== action) return false;
    if (!p.target) return true;
    if (kind === "fs") {
      const root = path.resolve(p.target);
      const full = path.resolve(target);
      return full === root || full.startsWith(root + path.sep);
    }
    return target === p.target;
  });
}

function check(kind: Permission["kind"], action: string | undefined, target: string, what: string): void {
  if (allowed(kind, action, target)) return;
  const need = kind + (action ? "." + action : "");
  const msg = `${what} needs the ${need} permission`;
  if (strict) throw new Error("Permission denied: " + msg);
  console.warn("[warning] " + msg);
}

export const builtins = {
  print: (...args: unknown[]) => console.log(...args),

  readFile(p: string): string {
    check("fs", "read", p, `readFile("${p}")`);
    return fs.readFileSync(p, "utf8");
  },

  writeFile(p: string, data: string): void {
    check("fs", "write", p, `writeFile("${p}")`);
    fs.writeFileSync(p, data);
  },

  async fetch(url: string): Promise<string> {
    const host = new URL(url).hostname;
    check("net", undefined, host, `fetch("${url}")`);
   const res = await globalThis.fetch(url, { redirect: "error" });
    return res.text();
  },

  getEnv(name: string): string | undefined {
    check("env", undefined, name, `getEnv("${name}")`);
    return process.env[name];
  },
};