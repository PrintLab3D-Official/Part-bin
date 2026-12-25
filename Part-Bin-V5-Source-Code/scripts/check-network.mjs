#!/usr/bin/env node
/* =====================================================================
   Parts Bin — network guard (V5 privacy rule)
   The app itself only goes online for the update check. Every other network
   call must be a click the user makes, and each one is tagged on its line:

       /* pb-net:<feature> *\/

   This script fails (exit 1) if it finds network code that is
     - untagged, or
     - tagged with a feature that isn't allowed in that file, or
     - anywhere in the Claude connector (which must never touch the network).
   20-ai.js may not be edited, so instead of tags it is pinned by a hash: if
   it changes, this fails until someone looks at the change and updates the pin.

   Run:  npm run check:network
   ===================================================================== */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const rel = p => relative(ROOT, p).split(sep).join("/");

/* feature -> files allowed to use it */
const ALLOWED = {
  update:   ["web/js/21-update.js"],
  autofill: ["web/js/07-items.js"],
  imgcopy:  ["web/js/07-items.js"],
  helper:   ["web/js/07-items.js"],
  rates:    ["web/js/25-calc.js"],
};
/* 20-ai.js: the assistant talks to the provider the user picked. Pinned, not tagged. */
/* re-pinned 19 Dec 2026 after the approved AI fixes (num_ctx, duplicate checks, delete message, real dates): reviewed, no network code added */
const PINNED = { "web/js/20-ai.js": "ed5d92db4cf48c8444b3489d86edd055c2c6014dfa7bef84f0fc52adc8219c9e" };

const JS_PATTERNS = [
  [/\bfetch\s*\(/, "fetch("],
  [/\.fetch\b/, ".fetch"],
  [/pbHttpFetch\(\)\s*\(/, "pbHttpFetch()("],
  [/XMLHttpRequest/, "XMLHttpRequest"],
  [/\bWebSocket\b/, "WebSocket"],
  [/\bEventSource\b/, "EventSource"],
  [/sendBeacon/, "sendBeacon"],
  [/\bupdater\b[\s\S]{0,40}\bcheck\s*\(/, "updater check("],
  [/downloadAndInstall/, "downloadAndInstall"],
  [/__TAURI__\s*\.\s*(updater|http)\b/, "Tauri network API"],
  [/plugin:(updater|http)\|/, "Tauri network command"],
  [/\.src\s*=\s*["'`]https?:/, "remote src ="],
  [/<(img|script|iframe|link|source|video|audio)\b[^>]*\b(src|href)\s*=\s*["']https?:/i, "remote tag"],
  [/url\(\s*["']?https?:/i, "css url(http"],
  [/@import\s+(url\()?["']?https?:/i, "@import http"],
];
const RUST_PATTERNS = [
  [/\breqwest\b/, "reqwest"], [/\bureq\b/, "ureq"], [/\bhyper\b/, "hyper"],
  [/TcpStream|UdpSocket|TcpListener/, "raw socket"],
];
const NODE_NET_PATTERNS = [
  ...JS_PATTERNS,
  [/(require\(|from\s+|import\(\s*)["'](node:)?(http|https|http2|net|dns|tls|dgram)["']/, "node network module"],
  [/child_process/, "child_process"],
];
/* Network-capable Tauri plugins the app is allowed to ship. A new one fails. */
const CARGO_NET_OK = ["tauri-plugin-http", "tauri-plugin-updater"];
const CARGO_NET_WATCH = /tauri-plugin-(http|updater|websocket|upload|localhost|socket|network)|reqwest|ureq|hyper/g;

const problems = [], notes = [];
const TAG = /pb-net:([a-z]+)/;

function walk(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n === "dist" || n.startsWith(".")) continue;
    const p = join(dir, n), st = statSync(p);
    if (st.isDirectory()) walk(p, exts, out);
    else if (exts.some(e => n.endsWith(e))) out.push(p);
  }
  return out;
}
function scan(file, patterns, { tagsAllowed }) {
  const r = rel(file);
  const src = readFileSync(file, "utf8");
  if (PINNED[r]) {
    const h = createHash("sha256").update(src.replace(/\r\n/g, "\n")).digest("hex");
    if (h !== PINNED[r]) problems.push(`${r}: changed since it was last reviewed (sha256 ${h.slice(0, 16)}…). Check its network use, then update PINNED in scripts/check-network.mjs.`);
    else notes.push(`${r}: pinned (AI assistant, user-chosen provider) — unchanged`);
    return;
  }
  src.split(/\r?\n/).forEach((line, i) => {
    for (const [re, what] of patterns) {
      if (!re.test(line)) continue;
      const m = line.match(TAG);
      if (!tagsAllowed) { problems.push(`${r}:${i + 1}: ${what} — the connector must never use the network`); break; }
      if (!m) { problems.push(`${r}:${i + 1}: untagged network code (${what}). Add /* pb-net:<feature> */ only if the user approved it.`); break; }
      const ok = ALLOWED[m[1]];
      if (!ok) { problems.push(`${r}:${i + 1}: unknown network feature "${m[1]}"`); break; }
      if (!ok.includes(r)) { problems.push(`${r}:${i + 1}: feature "${m[1]}" isn't allowed in this file`); break; }
      notes.push(`${r}:${i + 1}: ${m[1]}`);
      break;
    }
  });
}

/* 1. frontend */
for (const f of walk(join(ROOT, "web"), [".js", ".html", ".css"])) {
  if (f.endsWith(".bak")) continue;
  if (rel(f) === "web/assets/zxing.min.js") continue; // bundled barcode lib, offline
  scan(f, JS_PATTERNS, { tagsAllowed: true });
}
/* 2. Rust */
for (const f of walk(join(ROOT, "src-tauri", "src"), [".rs"])) scan(f, RUST_PATTERNS, { tagsAllowed: true });
const cargo = readFileSync(join(ROOT, "src-tauri", "Cargo.toml"), "utf8");
for (const m of cargo.match(CARGO_NET_WATCH) || []) if (!CARGO_NET_OK.includes(m)) problems.push(`src-tauri/Cargo.toml: network-capable dependency "${m}" is not on the allowed list`);
/* 3. Claude connector: zero network, full stop */
for (const f of walk(join(ROOT, "connector"), [".js", ".mjs", ".cjs"])) {
  if (rel(f).startsWith("connector/scripts/")) continue; // build/test helpers, not shipped
  scan(f, NODE_NET_PATTERNS, { tagsAllowed: false });
}
/* 4. zxing stays local-only */
const zx = join(ROOT, "web", "assets", "zxing.min.js");
if (existsSync(zx) && /https?:\/\/[^"'\s]*\.(js|json|wasm)/.test(readFileSync(zx, "utf8"))) notes.push("web/assets/zxing.min.js mentions a remote file URL (library comment/doc strings) — review if it changes");

console.log("Allowed network uses found:");
notes.forEach(n => console.log("  ok   " + n));
if (problems.length) {
  console.log("\nNETWORK RULE BROKEN:");
  problems.forEach(p => console.log("  FAIL " + p));
  process.exit(1);
}
console.log("\nPASS: no network code outside the approved places.");
