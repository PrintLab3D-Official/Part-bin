/* Build dist/parts-bin-connector-<version>.mcpb with the official MCPB CLI, from a
   clean staging folder that holds only what ships: manifest, icon, server/, and
   production node_modules (no dev tools, no tests). */
import { execSync } from "node:child_process";
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const stage = join(root, "dist", "stage");
const out = join(root, "dist", `parts-bin-connector-${pkg.version}.mcpb`);
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: "inherit" });
run("node scripts/sync-shared.mjs");
rmSync(stage, { recursive: true, force: true }); mkdirSync(stage, { recursive: true });
for (const f of ["manifest.json", "icon.png", "LICENSE", "server", "package-lock.json"]) cpSync(join(root, f), join(stage, f), { recursive: true });
writeFileSync(join(stage, "package.json"), JSON.stringify({ name: pkg.name, version: pkg.version, private: true, type: "module", main: pkg.main, license: pkg.license, dependencies: pkg.dependencies }, null, 2));
run("npm ci --omit=dev --ignore-scripts --no-audit --no-fund", stage);
run(`npx mcpb validate "${join(stage, "manifest.json")}"`);
if (existsSync(out)) rmSync(out);
run(`npx mcpb pack "${stage}" "${out}"`);
run(`npx mcpb info "${out}"`);
console.log("\nBuilt " + out);
