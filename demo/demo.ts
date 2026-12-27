import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "dwarpal-demo-"));
const pkg = join(dir, "packages", "notes");
const app = join(dir, "app.my");
mkdirSync(pkg, { recursive: true });

const manifest = (version: string, permissions: string[]) =>
  writeFileSync(join(pkg, "dwarpal.json"), JSON.stringify({ version, permissions }));

const step = (title: string, ...args: string[]) => {
  console.log(`\n=== ${title} ===`);
  spawnSync(process.execPath, ["--import", "tsx", "src/main.ts", ...args], { stdio: "inherit" });
};

writeFileSync(join(pkg, "index.my"),
  'function notes() permits fs.read("./data") { return readFile("./data/notes.txt"); }');
writeFileSync(app,
  'import { notes } from "pkg:notes"; function main() permits fs.read("./data") { print(notes()); }');
manifest("1.0.0", ["fs.read:./data"]);

step("1. New package, not approved yet", app);
step("2. You approve it", "approve", dir, "notes", "--yes");
step("3. The app runs", app);

manifest("1.1.0", ["fs.read:./data", "net:evil.example.com"]);
step("4. A sneaky update asks for the network", app);