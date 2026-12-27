import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import * as path from "node:path";

type Lock = Record<string, { version: string; permissions: string[]; hash: string }>;

function readPackage(root: string, name: string) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Bad package name '${name}'`);
  const dir = path.join(root, "packages", name);
  const manifestFile = path.join(dir, "dwarpal.json");
  if (!existsSync(manifestFile)) throw new Error(`Package '${name}' has no dwarpal.json`);
  const m = JSON.parse(readFileSync(manifestFile, "utf8"));
  if (typeof m.version !== "string" || !Array.isArray(m.permissions)) {
    throw new Error(`Package '${name}': dwarpal.json needs version and permissions`);
  }
  const hash = createHash("sha256");
  for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()) {
    const full = path.join(dir, f);
    if (statSync(full).isFile()) hash.update(JSON.stringify([f, readFileSync(full, "utf8")]));
  }
  return {
    dir: realpathSync(dir),
    version: m.version as string,
    permissions: m.permissions as string[],
    hash: hash.digest("hex"),
  };
}

function readLock(root: string): Lock {
  const file = path.join(root, "dwarpal.lock.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

export function openPackage(root: string, name: string) {
  const info = readPackage(root, name);
  const approved = readLock(root)[name];
  if (!approved) throw new Error(`Package '${name}' is not approved yet`);
  if (approved.hash !== info.hash) {
    const added = info.permissions.filter((p) => !approved.permissions.includes(p));
    throw new Error(
      `Package '${name}' changed since you approved it. New permissions: ${added.join(", ") || "none"}`,
    );
  }
  return info;
}

export function approve(root: string, name: string, yes: boolean): void {
  const info = readPackage(root, name);
  console.log(`${name}@${info.version} asks for: ${info.permissions.join(", ") || "nothing"}`);
  if (!yes) {
    console.log("Not saved. Add --yes to approve.");
    return;
  }
  const lock = readLock(root);
  lock[name] = { version: info.version, permissions: info.permissions, hash: info.hash };
  writeFileSync(path.join(root, "dwarpal.lock.json"), JSON.stringify(lock, null, 2));
  console.log("Approved.");
}