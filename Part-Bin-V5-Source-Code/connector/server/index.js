#!/usr/bin/env node
/* =====================================================================
   Parts Bin connector — LOADER (the part installed in Claude)
   ---------------------------------------------------------------------
   The tools live in core.js + views.js + shared/match.cjs. Parts Bin builds
   a copy of those three files into app.exe and, while "Allow Claude
   connection" is on, keeps them up to date in
       <Parts Bin data>/claude/connector/   (+ version.json with SHA-256s)
   so updating Parts Bin updates the connector too — no new .mcpb needed.

   At every start this loader:
     1. checks Parts Bin's copy: version.json readable, same API, every file
        present with the right SHA-256 (catches half-written/damaged files);
     2. imports it and builds the server with it;
     3. if ANY of that fails — or its version is older than the copy built in
        here — it uses the built-in copy (./core.js) instead.
   So Claude always gets working tools. Libraries (MCP SDK, zod, MCP Apps)
   stay here and are handed to the core as `deps`; the core imports no
   packages. A change that needs a new library bumps LOADER_API/CORE_API and
   needs a new .mcpb (the old loader then keeps using its built-in copy).
   Nothing is written, nothing goes over the network. stdout is JSON-RPC
   only — every message from here goes to stderr.
   ===================================================================== */
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
export const LOADER_API = 1;
export const LOADER_VERSION = "5.2.0";
const APP_ID = "com.printlab3d.partsbin";
const CORE_FILES = ["core.js", "views.js", "shared/match.cjs"];
const log = (...a) => { try { process.stderr.write("[parts-bin loader] " + a.join(" ") + "\n"); } catch { } };

/* Same folder rules as core.js / the app. */
function claudeDir() {
  if (process.env.PARTSBIN_DIR) return process.env.PARTSBIN_DIR;
  if (process.platform === "win32") return join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), APP_ID, "claude");
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", APP_ID, "claude");
  return join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), APP_ID, "claude");
}
const newer = (a, b) => { const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

function baseDeps() {
  let appsClientSource = "";
  try { appsClientSource = readFileSync(require.resolve("@modelcontextprotocol/ext-apps/app-with-deps"), "utf8"); } catch (e) { log("MCP Apps client bundle not found:", e.message); }
  return { McpServer, z, registerAppTool, registerAppResource, RESOURCE_MIME_TYPE, appsClientSource };
}

/* Parts Bin's copy: returns {mod, version} or throws with a plain reason. */
async function importAppCopy() {
  const dir = join(claudeDir(), "connector");
  const vf = join(dir, "version.json");
  if (!existsSync(vf)) throw new Error("Parts Bin hasn't delivered a copy (connection off, or an older Parts Bin)");
  let v; try { v = JSON.parse(readFileSync(vf, "utf8")); } catch { throw new Error("version.json is damaged"); }
  if (v.api !== LOADER_API) throw new Error(`Parts Bin's copy needs connector API ${v.api}, this installed connector has ${LOADER_API} — install the newer .mcpb`);
  for (const f of CORE_FILES) {
    const p = join(dir, f);
    if (!existsSync(p)) throw new Error(f + " is missing");
    const h = createHash("sha256").update(readFileSync(p)).digest("hex");
    if (!v.files || v.files[f] !== h) throw new Error(f + " doesn't match version.json (half-written or damaged)");
  }
  const mod = await import(pathToFileURL(join(dir, "core.js")).href);
  if (mod.CORE_API !== LOADER_API || typeof mod.buildServer !== "function") throw new Error("core.js has the wrong API");
  return { mod, version: String(mod.CORE_VERSION || v.version || "0") };
}

/* Build the server from the best working copy. Never throws unless the built-in copy itself is broken. */
export async function loadServer() {
  const deps = baseDeps();
  const builtin = await import("./core.js");
  let reason = "";
  try {
    const app = await importAppCopy();
    if (newer(builtin.CORE_VERSION, app.version)) throw new Error(`the built-in copy (${builtin.CORE_VERSION}) is newer than Parts Bin's (${app.version})`);
    const loaderInfo = { source: "app", version: app.version, loaderVersion: LOADER_VERSION };
    const server = app.mod.buildServer({ ...deps, loaderInfo });
    if (!server || typeof server.connect !== "function") throw new Error("Parts Bin's copy didn't build a server");
    log("using Parts Bin's copy", app.version);
    return { server, mod: app.mod, loaderInfo };
  } catch (e) { reason = e && e.message || String(e); log("using the built-in copy:", reason); }
  const loaderInfo = { source: "builtin", version: builtin.CORE_VERSION, loaderVersion: LOADER_VERSION, reason };
  return { server: builtin.buildServer({ ...deps, loaderInfo }), mod: builtin, loaderInfo };
}

/* Start on stdio unless imported by the tests. */
if (!process.env.PARTSBIN_CONNECTOR_NO_START) {
  const { server, mod } = await loadServer();
  try { if (typeof mod.pruneOldResults === "function") mod.pruneOldResults(); } catch { }
  await server.connect(new StdioServerTransport());
}
