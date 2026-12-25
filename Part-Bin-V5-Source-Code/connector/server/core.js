/* =====================================================================
   Parts Bin connector — the tools themselves (CORE)
   ---------------------------------------------------------------------
   • Reads ONLY the file Parts Bin writes when "Let Claude connect to Parts Bin"
     is on:   <Parts Bin data>/claude/inventory.json
   • Asks for changes ONLY by dropping a request file in claude/inbox/. Parts Bin
     itself checks and applies it (with undo), and answers in claude/results/.
     Deleting anything always waits for the user's OK inside Parts Bin.
   • No network access of any kind. It never reads anything else on the PC.

   Self-updating (V5.1): this file, views.js and shared/match.cjs are the part
   of the connector that changes. Parts Bin builds a copy of them into app.exe
   and writes it to <Parts Bin data>/claude/connector/ whenever the Claude
   connection is on; the loader (index.js, the one installed in Claude) runs
   that copy, or its own built-in copy if the app's is missing or broken.
   So this file must NOT import any package: every library comes in through
   `deps` from the loader (only node: built-ins and ./ files are allowed).
   If a change ever needs a NEW library, bump CORE_API here AND the loader's
   LOADER_API, and the .mcpb has to be installed again.
   ===================================================================== */
import { buildViewHtml } from "./views.js";
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("./shared/match.cjs");
/* What the loader checks: API = which libraries/deps it expects; VERSION = which copy is newer. */
export const CORE_API = 1;
export const CORE_VERSION = "5.8.2";
const VERSION = CORE_VERSION;

/* Repeating events are stored once (first day + repeat). Same rules as calEventOccursOn in web/js/26-tasks.js. */
const REPEATS = ["daily", "weekly", "monthly"];
const dayNum = k => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };
const keyOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
export function eventOccursOn(e, k) {
  if (!e || !e.date || k < e.date) return false;
  if (k === e.date) return true;
  if (!REPEATS.includes(e.repeat)) return false;
  if (e.repeat === "daily") return true;
  if (e.repeat === "weekly") return (dayNum(k) - dayNum(e.date)) % 7 === 0;
  const kd = new Date(dayNum(k) * 864e5), last = new Date(Date.UTC(kd.getUTCFullYear(), kd.getUTCMonth() + 1, 0)).getUTCDate();
  return kd.getUTCDate() === Math.min(+e.date.slice(8, 10), last);
}
/* Events in [from, to]; repeating ones become one entry per matching day (seriesDate = first day, id = the series id). With no from/to nothing is expanded. */
export function expandEvents(events, from, to) {
  if (!from && !to) return events.map(e => ({ ...e, repeat: e.repeat || "" }));   /* no range: one entry per stored event */
  const rep = events.filter(e => REPEATS.includes(e.repeat));
  const plain = events.filter(e => !REPEATS.includes(e.repeat) && (!from || e.date >= from) && (!to || e.date <= to));
  if (!rep.length) return plain.map(e => ({ ...e, repeat: "" }));
  const lo = dayNum(from || ""), hi = dayNum(to || "");
  const first = Math.min(...rep.map(e => dayNum(e.date)));
  const a = isNaN(lo) ? first : Math.max(lo, first), b = isNaN(hi) ? a + 92 : hi;   /* no end given: three months from the start */
  const out = plain.map(e => ({ ...e, repeat: "" }));
  for (let n = a, count = 0; n <= b && count < 1500; n++) for (const e of rep) if (eventOccursOn(e, keyOf(n))) { out.push({ ...e, date: keyOf(n), seriesDate: e.date }); count++; }
  return out.sort((x, y) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")));
}
const SCHEMA_SUPPORTED = 1;
const APP_ID = "com.printlab3d.partsbin";

/* ---------- where Parts Bin keeps the shared folder (same rules as the app) ---------- */
export function claudeDir() {
  if (process.env.PARTSBIN_DIR) return process.env.PARTSBIN_DIR;
  if (process.platform === "win32") return join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), APP_ID, "claude");
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", APP_ID, "claude");
  return join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), APP_ID, "claude");
}
const OFF_MSG = "Parts Bin isn't sharing its inventory with Claude right now. Ask the user to open Parts Bin → Settings → Online & Claude and turn on \"Online mode\" and \"Allow Claude connection\". (If Parts Bin isn't installed on this computer, this connector has nothing to read.)";

class UserFacing extends Error {}
export function loadInventory() {
  const f = join(claudeDir(), "inventory.json");
  if (!existsSync(f)) throw new UserFacing(OFF_MSG);
  let d;
  try { d = JSON.parse(readFileSync(f, "utf8")); }
  catch { throw new UserFacing("Parts Bin's shared file is being written or is damaged. Try again in a moment; if it keeps happening, turn \"Let Claude connect to Parts Bin\" off and on again."); }
  if (!d || typeof d !== "object") throw new UserFacing("Parts Bin's shared file is empty.");
  if (Number(d.schema) > SCHEMA_SUPPORTED) throw new UserFacing(`This Parts Bin (V${d.appVersion || "?"}) shares its data in a newer format (version ${d.schema}) than this connector understands (version ${SCHEMA_SUPPORTED}). Download the latest Parts Bin connector from the Parts Bin GitHub page and install it in Claude again.`);
  for (const k of ["parts", "compartments", "projects", "orders", "tasks", "events"]) if (!Array.isArray(d[k])) d[k] = [];
  return d;
}

/* ---------- small helpers ---------- */
const s = v => (v == null ? "" : String(v)).trim();
const low = v => s(v).toLowerCase();
const partBrief = p => ({ partId: p.partId, name: p.name, value: p.value || undefined, package: p.package || undefined, mfr: p.mfr || undefined, mpn: p.mpn || undefined, originalId: p.originalId || undefined, qty: p.qty, stock: p.stock, ...placeOf(p) });
/* Location fields for every result. V5.1: a cabinet cell can hold several parts, one per section,
   so `section` is given whenever the part is in a cell (null otherwise). Older app exports have no
   section — then it is 1 for a cell part. */
function placeOf(p) {
  const c = p.compartment;
  return { where: whereText(p), compartment: c ? c.name : null, cell: c ? c.cell || null : null, section: c && c.cell ? (c.section || 1) : null };
}
function whereText(p) {
  const c = p.compartment;
  if (c) return c.where || (c.name + (c.cell ? " · " + c.cell : "") + (c.cell && c.sections > 1 ? " · section " + (c.section || 1) : ""));
  return p.location || "not placed";
}
/* Compartment names: case and extra spaces don't matter ("Drawer 6x3" finds "Drawer  6x3"). */
const cname = v => low(v).replace(/\s+/g, " ");
function findComp(d, ref) {
  const r = cname(ref); if (!r) return null;
  const inName = d.compartments.filter(x => cname(x.name).includes(r));
  return d.compartments.find(x => x.id === ref) || d.compartments.find(x => cname(x.name) === r) || (inName.length === 1 ? inName[0] : null);
}
/* The parts in one export cell with their sections (older exports: just partId). */
const cellPartsOf = x => x.parts && x.parts.length ? x.parts : (x.partId ? [{ partId: x.partId, section: 1 }] : []);
function findPart(d, ref) {
  const r = low(ref); if (!r) return null;
  return d.parts.find(p => low(p.partId) === r) || d.parts.find(p => low(p.originalId) === r || (p.originalIds || []).some(x => low(x.id) === r)) ||
    d.parts.find(p => p.mpn && M.keysOf({ mpn: p.mpn }).mpn === M.keysOf({ mpn: ref }).mpn) || null;
}
function textMatch(p, q) {
  const hay = [p.partId, p.name, p.value, p.package, p.mfr, p.mpn, p.originalId, ...(p.originalIds || []).flatMap(x => [x.id, x.company]), p.barcode, p.notes, p.typeLabel, whereText(p), p.filament && p.filament.material, p.filament && p.filament.colorName].map(low).join(" ");
  return low(q).split(/\s+/).filter(Boolean).every(t => hay.includes(t));
}
const out = obj => ({ content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 1) }] });
const fail = msg => ({ content: [{ type: "text", text: msg }], isError: true });
function guard(fn) {
  return async args => {
    try { return await fn(args || {}); }
    catch (e) { return fail(e instanceof UserFacing ? e.message : "Something went wrong reading Parts Bin's data: " + (e && e.message || e)); }
  };
}

/* Today in this PC's time zone (toISOString would give yesterday every Australian morning). */
export function localToday(d = new Date()) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
/* Weekly routines: one open entry per week in [from, to], from today on, unless that week is already a saved task. */
export function expandSeries(d, from, to, max = 1500) {
  const today = localToday(), lo = from && from > today ? from : today;
  const hi = to || keyOf(dayNum(today) + 90), a = dayNum(lo), b = dayNum(hi), list = [];
  if (isNaN(a) || isNaN(b)) return list;
  const saved = new Set(d.tasks.filter(t => t.seriesId).map(t => t.seriesId + "|" + t.occ));
  for (const s of (d.taskSeries || [])) {
    const first = dayNum(s.start); if (isNaN(first)) continue;
    for (let n = first + Math.max(0, Math.ceil((a - first) / 7)) * 7; n <= b && list.length < max; n += 7) {
      const k = keyOf(n); if (s.stoppedOn && k >= s.stoppedOn) break; if (saved.has(s.id + "|" + k)) continue;
      list.push({ id: "sv:" + s.id + ":" + k, text: s.text, done: false, status: "open", date: k, day: k, repeat: "weekly", seriesId: s.id, occ: k });
    }
  }
  return list;
}
/* Same filters as search_parts. */
function filterParts(d, a) {
  const wantV = a.value ? (M.normValue(a.value) || M.valueFromText(a.value)) : "";
  const wantP = a.package ? M.normPackage(a.package) : "";
  return d.parts.filter(p => {
    if (a.text && !textMatch(p, a.text)) return false;
    if (a.inStockOnly && !(p.qty > 0)) return false;
    if (a.type && low(p.type) !== low(a.type)) return false;
    if (a.brand && !low(p.mfr).includes(low(a.brand))) return false;
    if (a.company && !(p.originalIds || []).some(x => low(x.company).includes(low(a.company)))) return false;
    const k = M.keysOf(p);
    if (a.value && (wantV ? k.value !== wantV : !low(p.value + " " + p.name).includes(low(a.value)))) return false;
    if (a.package && k.pkg !== wantP) return false;
    return true;
  });
}
/* Everything in one compact object for get_inventory / the inventory resource. */
function compactInventory(d, includeArchived) {
  const drop = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== null && v !== undefined && !(Array.isArray(v) && !v.length) && v !== 0 || false));
  return {
    exportedAt: d.exportedAt, currency: d.currency, canEdit: !(d.permissions && d.permissions.edit === false),
    parts: d.parts.map(p => drop({ id: p.partId, type: p.typeLabel || p.type, name: p.name, value: p.value, package: p.package, mfr: p.mfr, mpn: p.mpn,
      ids: (p.originalIds || []).map(x => x.company ? x.id + " (" + x.company + ")" : x.id), qty: p.qty === 0 ? "0" : p.qty, stock: p.stock === "in" ? "" : p.stock, lowAt: p.low, where: whereText(p), notes: p.notes,
      filament: p.filament ? [p.filament.material, p.filament.colorName, p.filament.diameter, p.filament.spools && p.filament.spools.length ? p.filament.spools.map(x => "spool " + x.spool + " " + x.grams + "g" + (x.inUse ? " (in use)" : "")).join(" / ") : p.filament.weight && p.filament.weight + "g"].filter(Boolean).join(", ") : "" })),
    compartments: d.compartments.map(c => ({ name: c.name, kind: c.kind, size: c.rows + "x" + c.cols })),
    projects: d.projects.filter(p => includeArchived || !p.archived).map(p => ({ name: p.name, desc: p.desc || undefined, parts: p.parts.map(x => `${x.partId || "?"} ${x.name} need ${x.qtyNeeded} have ${x.qtyHave}`), todo: p.checklist.filter(x => !x.done).map(x => x.text) })),
    openOrders: d.orders.filter(o => o.status !== "arrived" && (includeArchived || !o.archived)).map(o => ({ name: o.name, expected: o.expected || undefined, lines: o.lines.map(l => `${l.qty}x ${l.name}`) })),
    tasks: d.tasks.filter(t => !t.done && t.status !== "stopped").concat(expandSeries(d, "", keyOf(dayNum(localToday()) + 28), 200)).map(t => (t.day || t.date ? (t.day || t.date) + ": " : "") + t.text + (t.repeat ? " (weekly)" : "") + (t.status === "missed" ? " (NOT DONE)" : "") + (t.progress ? " [checklist " + t.progress + "]" : "")),
    events: d.events.map(e => `${e.date}${e.time ? " " + e.time : ""} ${e.title}${e.repeat ? " (repeats " + e.repeat + ")" : ""}${e.color ? " [" + e.color + "]" : ""}`)
  };
}

/* ---------- change requests (the app applies them) ---------- */
function newId() { return Date.now().toString(36) + "-" + randomBytes(5).toString("hex"); }
function readJson(f) { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } }
function appAlive() { const a = readJson(join(claudeDir(), "alive.json")); return a && Date.now() - Number(a.ts) < 25000 ? a : null; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NO_EDIT_MSG = "Parts Bin lets Claude look but not change anything. If the user wants Claude to make this change, they can turn on Parts Bin → Settings → Online & Claude → \"Allow Claude to edit\" and ask again. (Nothing was changed.)";
export async function sendRequest(op, args, waitMs = 8000) {
  const dir = claudeDir();
  if (!existsSync(join(dir, "inventory.json"))) throw new UserFacing(OFF_MSG);
  const inv = readJson(join(dir, "inventory.json"));
  if (inv && inv.permissions && inv.permissions.edit === false) throw new UserFacing(NO_EDIT_MSG);
  const id = newId();
  mkdirSync(join(dir, "inbox"), { recursive: true });
  const f = join(dir, "inbox", id + ".json");
  writeFileSync(f + ".tmp", JSON.stringify({ id, op, args, ts: Date.now(), from: "parts-bin-connector " + VERSION }));
  renameSync(f + ".tmp", f);
  const resFile = join(dir, "results", id + ".json");
  const until = Date.now() + waitMs;
  while (Date.now() < until) {
    await sleep(250);
    const r = readJson(resFile);
    if (r) return { id, ...r };
  }
  const alive = appAlive();
  if (!alive) return { id, status: "queued", message: "Parts Bin isn't open, so the change is queued. It will be checked and applied the next time Parts Bin opens. Request id: " + id + " (use get_change_status to check)." };
  if (alive.locked) return { id, status: "queued", message: "Parts Bin is open but locked with its PIN; the change will be applied once it is unlocked. Request id: " + id };
  return { id, status: "queued", message: "Parts Bin hasn't answered yet. Request id: " + id + " — use get_change_status to check." };
}
export function pruneOldResults() {
  try {
    const d = join(claudeDir(), "results"); if (!existsSync(d)) return;
    const cutoff = Date.now() - 7 * 86400000;
    for (const n of readdirSync(d)) { const p = join(d, n); try { if (statSync(p).mtimeMs < cutoff) unlinkSync(p); } catch { } }
  } catch { }
}
const changeReply = r => r.status === "rejected" ? fail("Parts Bin said no: " + r.message) : out(r);

/* ---------- BOM csv (optional convenience; Claude usually sends rows) ---------- */
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false; const t = String(text || "").replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === "," || c === "\t" || c === ";") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => s(x)));
}
const CSV_COLS = {
  designator: ["designator", "reference", "refdes", "ref"],
  qty: ["quantity", "qty", "count", "pcs"],
  lcsc: ["lcsc part #", "lcsc part", "lcsc#", "lcsc", "supplier part", "supplier part #", "jlcpcb part #", "original id"],
  mpn: ["manufacturer part", "manufacturer part number", "mpn", "mfr part #", "mfr. part #", "part number"],
  package: ["footprint", "package", "case"],
  value: ["value", "comment", "val"],
  name: ["name", "description", "part", "component"],
};
export function csvToRows(text) {
  const rows = parseCsv(text); if (!rows.length) return [];
  let hi = -1, map = {};
  for (let i = 0; i < Math.min(rows.length, 12) && hi < 0; i++) {
    const m = {};
    rows[i].forEach((h, j) => { const k = low(h).replace(/\s+/g, " "); for (const f in CSV_COLS) if (m[f] === undefined && CSV_COLS[f].includes(k)) { m[f] = j; break; } });
    if (Object.keys(m).length >= 2) { hi = i; map = m; }
  }
  if (hi < 0) throw new UserFacing("Couldn't find a header row in that CSV (looked for Designator, Quantity, Comment/Value, Footprint, Manufacturer Part, LCSC Part #).");
  return rows.slice(hi + 1).map(r => { const o = {}; for (const f in map) o[f] = s(r[map[f]]); o.qty = parseFloat(o.qty) || 1; return o; }).filter(o => o.value || o.name || o.mpn || o.lcsc);
}

/* ---------- the server ---------- */
/* deps (from the loader): { McpServer, z, registerAppTool, registerAppResource, RESOURCE_MIME_TYPE, appsClientSource, loaderInfo } */
export function buildServer(deps) {
  const { McpServer, z, registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } = deps;
  const server = new McpServer({ name: "parts-bin", version: VERSION }, {
    instructions: "Parts Bin is the user's own parts inventory app on this PC (electronics, filament, PCBs, screws and more, stored in labelled compartments). " +
      "Look at it yourself whenever it could help — the user should never need a command: if they mention a part, a value, a project, a build, a BOM, an order, restocking, or ask what they can make, check Parts Bin first. " +
      "get_inventory returns everything in one go (good for open questions like 'what can I build?'); search_parts / get_part / where_is are quicker for one thing; inventory_overview is a quick summary; check_bom checks a BOM against stock. " +
      "Visuals: show_inventory_overview, show_parts, show_bom_check and show_compartment draw a panel in the chat in Parts Bin's look. Use them when the user asks to see or show something, for a BOM check with several lines, or when a drawer map makes 'where is it' clearer, not for every small lookup. " +
      "Filament: each spool has its own grams (filament.spools; inUse is the one prints come from). When the user says a print used some grams, use log_print; to correct a spool use set_spool. " +
      "Part IDs look like C-0001. Quantities are real stock counts — never guess them. Changes are requests that Parts Bin applies and logs with Undo; deletes always wait for the user's OK in the app; if editing is switched off in Parts Bin, say so instead of retrying. " +
      "Orders and projects can be created and edited too: marking an order arrived adds its products to stock, and parts put in a project are taken out of stock — say so when you do it. When you have several changes, send them in ONE batch_changes call (or tick several steps with steps: [...]) instead of one call each. Deleting and printing labels show the user a pop-up in Parts Bin and wait for their OK. " +
      "A cabinet drawer can hold several parts, one per section; locations include the section (e.g. 'Drawer 6x3 · #14 · section 2')."
  });
  const RO = { readOnlyHint: true, openWorldHint: false };
  const ADD = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const EDIT = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

  server.registerTool("search_parts", {
    title: "Search parts", annotations: RO,
    description: "Search the Parts Bin inventory. Text matches name, value, package, manufacturer, MPN, Original ID, part ID, notes and location (all words must match). Filters are optional. Returns up to `limit` parts with quantity, stock state and where each one is (compartment, cell and section).",
    inputSchema: z.object({
      text: z.string().optional().describe("Words to look for, e.g. '10k 0603' or 'ESP32'"),
      value: z.string().optional().describe("Component value, any notation: 4k7, 4.7kΩ, 100nF, 0.1uF"),
      package: z.string().optional().describe("Package / footprint, e.g. 0603, SOT-23, SOIC-8"),
      brand: z.string().optional().describe("Manufacturer name (part of it is fine)"),
      company: z.string().optional().describe("Only parts with an Original ID from this company / supplier (part of the name is fine)"),
      inStockOnly: z.boolean().optional().describe("Only parts with quantity above 0"),
      type: z.string().optional().describe("components, filament, pcbs, screws, or a custom tab key"),
      limit: z.number().int().min(1).max(200).optional()
    })
  }, guard(async a => {
    const d = loadInventory();
    const wantV = a.value ? (M.normValue(a.value) || M.valueFromText(a.value)) : "";
    const wantP = a.package ? M.normPackage(a.package) : "";
    let list = d.parts.filter(p => {
      if (a.text && !textMatch(p, a.text)) return false;
      if (a.inStockOnly && !(p.qty > 0)) return false;
      if (a.type && low(p.type) !== low(a.type)) return false;
      if (a.brand && !low(p.mfr).includes(low(a.brand))) return false;
      if (a.company && !(p.originalIds || []).some(x => low(x.company).includes(low(a.company)))) return false;
      const k = M.keysOf(p);
      if (a.value && (wantV ? k.value !== wantV : !low(p.value + " " + p.name).includes(low(a.value)))) return false;
      if (a.package && k.pkg !== wantP) return false;
      return true;
    });
    const total = list.length; list = list.slice(0, a.limit || 25);
    return out({ found: total, showing: list.length, parts: list.map(partBrief) });
  }));

  server.registerTool("get_part", {
    title: "Get one part", annotations: RO,
    description: "Everything Parts Bin knows about one part: value, package, manufacturer, MPN, Original ID, quantity, low-stock level, stock state, compartment/cell, price, buy link, notes, and which projects use it.",
    inputSchema: z.object({ part: z.string().describe("Part ID (C-0001), Original ID (e.g. C25804) or manufacturer part number") })
  }, guard(async a => {
    const d = loadInventory(); const p = findPart(d, a.part);
    if (!p) return fail(`No part "${a.part}" in Parts Bin. Try search_parts.`);
    const usedIn = d.projects.filter(pr => pr.parts.some(x => x.partId === p.partId)).map(pr => ({ project: pr.name, qtyNeeded: pr.parts.find(x => x.partId === p.partId).qtyNeeded }));
    const pl = placeOf(p);
    return out({ ...p, where: pl.where, cell: pl.cell, section: pl.section, usedInProjects: usedIn });
  }));

  server.registerTool("where_is", {
    title: "Where is a part", annotations: RO,
    description: "Which compartment, cell/drawer and section a part is in (e.g. \"Drawer 6x3 · #14 · section 2\"). One drawer can hold several parts, one per section; sharedWith lists the others in the same drawer. Give a part ID, Original ID, MPN, or words from its name.",
    inputSchema: z.object({ part: z.string() })
  }, guard(async a => {
    const d = loadInventory(); const one = findPart(d, a.part);
    const hits = one ? [one] : d.parts.filter(p => textMatch(p, a.part)).slice(0, 20);
    if (!hits.length) return fail(`Nothing matching "${a.part}" in Parts Bin.`);
    const shared = p => {
      if (!p.compartment || !p.compartment.cell) return undefined;
      const c = d.compartments.find(x => x.id === p.compartment.id); const cell = c && c.cells.find(x => x.label === p.compartment.cell);
      const o = cell ? cellPartsOf(cell).filter(q => q.partId !== p.partId).map(q => { const op = d.parts.find(z => z.partId === q.partId); return { partId: q.partId, name: op ? op.name : "", section: q.section }; }) : [];
      return o.length ? o : undefined;
    };
    return out(hits.map(p => ({ partId: p.partId, name: p.name, qty: p.qty, ...placeOf(p), sharedWith: shared(p) })));
  }));

  server.registerTool("compartment_contents", {
    title: "What's in a compartment", annotations: RO,
    description: "Everything stored in one compartment (drawer cabinet, shelf, bag…), cell by cell. Each cell (drawer) can hold several parts, one per section: `cells` lists every filled cell with its sections, `parts` is the flat list with cell and section. Use list_compartments to see names.",
    inputSchema: z.object({ compartment: z.string().describe("Compartment name (or part of it) or id") })
  }, guard(async a => {
    const d = loadInventory(); const c = findComp(d, a.compartment);
    if (!c) return fail(`No single compartment matches "${a.compartment}". Compartments: ${d.compartments.map(x => x.name).join(", ") || "none"}.`);
    const parts = d.parts.filter(p => p.compartment && p.compartment.id === c.id);
    const byPid = {}; parts.forEach(p => byPid[p.partId] = p);
    const cells = c.mode === "simple" ? undefined : c.cells.map(x => ({ cell: x.label, index: x.index, parts: cellPartsOf(x).filter(q => byPid[q.partId]).map(q => ({ section: q.section, partId: q.partId, name: byPid[q.partId].name, qty: byPid[q.partId].qty, stock: byPid[q.partId].stock })) })).filter(x => x.parts.length);
    return out({ compartment: c.name, kind: c.kind, mode: c.mode, size: c.rows + "×" + c.cols, sectionsPerCell: c.sections || 1, count: parts.length, cells, parts: parts.map(p => ({ cell: p.compartment.cell || "(anywhere in it)", ...partBrief(p) })) });
  }));

  server.registerTool("low_stock", {
    title: "Low and out of stock", annotations: RO,
    description: "Parts at or below their low-stock alert level, plus anything with quantity 0.",
    inputSchema: z.object({ includeOut: z.boolean().optional().describe("Include parts at 0 (default true)") })
  }, guard(async a => {
    const d = loadInventory();
    const list = d.parts.filter(p => p.stock === "low" || (a.includeOut !== false && p.stock === "out"));
    return out({ count: list.length, parts: list.map(p => ({ ...partBrief(p), lowAlertAt: p.low, buyLink: p.buyLink || undefined })) });
  }));

  server.registerTool("check_bom", {
    title: "Check a BOM against stock", annotations: RO,
    description: "Check a bill of materials against the inventory. Each line is matched by Original ID (LCSC-style number) first, then manufacturer part number, then value + package, then name, and comes back as have / short (by how many) / missing, with the match method used. Send `rows` (preferred) or the BOM as CSV text in `csv`. `boards` multiplies every quantity.",
    inputSchema: z.object({
      rows: z.array(z.object({
        designator: z.string().optional(), value: z.string().optional(), package: z.string().optional(),
        mpn: z.string().optional(), lcsc: z.string().optional().describe("Original ID / LCSC part number"),
        name: z.string().optional().describe("Comment / description"), qty: z.number().optional().describe("Quantity per board")
      })).optional(),
      csv: z.string().optional().describe("BOM as CSV text with a header row"),
      boards: z.number().int().min(1).max(10000).optional()
    })
  }, guard(async a => {
    const d = loadInventory();
    const rows = a.rows && a.rows.length ? a.rows : (a.csv ? csvToRows(a.csv) : null);
    if (!rows || !rows.length) return fail("Send the BOM as `rows` (designator, value, package, mpn, lcsc, qty) or as `csv`.");
    const lines = M.checkBom(rows, d.parts, { boards: a.boards || 1 });
    const sum = { lines: lines.length, have: lines.filter(l => l.status === "have").length, short: lines.filter(l => l.status === "short").length, missing: lines.filter(l => l.status === "missing").length };
    const byMethod = {}; lines.forEach(l => byMethod[l.method] = (byMethod[l.method] || 0) + 1);
    return out({ boards: a.boards || 1, summary: sum, matchedBy: byMethod, lines: lines.map(l => ({ ...l, where: l.partId ? whereText(d.parts.find(p => p.partId === l.partId)) : undefined })) });
  }));

  server.registerTool("list_projects", {
    title: "List projects", annotations: RO,
    description: "Projects (with ids) with the parts each needs (and how many are in stock) and their numbered checklist steps.",
    inputSchema: z.object({ includeArchived: z.boolean().optional() })
  }, guard(async a => {
    const d = loadInventory();
    return out(d.projects.filter(p => a.includeArchived || !p.archived));
  }));

  server.registerTool("list_orders", {
    title: "List orders", annotations: RO,
    description: "Orders (with ids; pending or arrived) with their product lines. Tracking numbers are never shared by Parts Bin.",
    inputSchema: z.object({ status: z.enum(["pending", "arrived", "all"]).optional(), includeArchived: z.boolean().optional() })
  }, guard(async a => {
    const d = loadInventory();
    return out(d.orders.filter(o => (a.includeArchived || !o.archived) && (!a.status || a.status === "all" || o.status === a.status)));
  }));

  server.registerTool("list_compartments", {
    title: "List compartments", annotations: RO,
    description: "All storage compartments with their kind, size, and how many parts are in each.",
    inputSchema: z.object({})
  }, guard(async () => {
    const d = loadInventory();
    return out(d.compartments.map(c => ({ id: c.id, name: c.name, kind: c.kind, mode: c.mode, size: c.rows + "×" + c.cols, location: c.location || undefined, parts: d.parts.filter(p => p.compartment && p.compartment.id === c.id).length, sectionsPerCell: c.sections || 1, cellsWithSeveralParts: c.cells.filter(x => cellPartsOf(x).length > 1).map(x => x.label), namedCells: c.cells.filter(x => !/^#\d+$/.test(x.label)).map(x => x.label) })));
  }));

  server.registerTool("list_tasks", {
    title: "List tasks and calendar", annotations: RO,
    description: "Daily tasks (open by default) and calendar events, optionally between two dates (YYYY-MM-DD). Repeating events (repeat daily/weekly/monthly) are expanded: each matching day in the range is its own entry (`date` = that day, `seriesDate` = the first day; `id` is the series id, so editing or deleting it changes the whole series). Pass from and to to see them; with no range they stay one entry. Each task belongs to ONE day (`day`); nothing rolls forward. `status` is open, done, missed (not done: the day ended without a tick, waiting for the user to reschedule it) or stopped (never rescheduled, kept saved). Weekly tasks are one routine (`taskSeries`) shown on every future week: list_tasks expands them over from/to as open tasks with id `sv:<routine>:<day>` (usable in complete_task, edit_task, delete_task = skip that week). Not-done tasks are always listed. Filter with status. Count a day's progress only from tasks whose `day` is that day. A task with a checklist also has `checklist` (each item's id, text, done, in order) and `progress` such as 3/5.",
    inputSchema: z.object({ from: z.string().optional(), to: z.string().optional(), includeDone: z.boolean().optional(), status: z.enum(["open", "done", "missed", "stopped"]).optional() })
  }, guard(async a => {
    const d = loadInventory(); const inRange = x => (!a.from || !x || x >= a.from) && (!a.to || !x || x <= a.to);
    const dayOf = t => t.day !== undefined ? t.day : t.date;   /* exports before 5.0.2 have no day */
    const stOf = t => t.status || (t.done ? "done" : "open");
    let tasks = d.tasks.filter(t => (a.status ? stOf(t) === a.status : (a.includeDone || !t.done)) && (stOf(t) === "missed" || inRange(dayOf(t))));
    if (!a.status || a.status === "open") tasks.push(...expandSeries(d, a.from, a.to));
    return out({ tasks, events: expandEvents(d.events, a.from, a.to) });
  }));

  /* ---- the whole inventory at once (no pop-up) ---- */
  server.registerTool("get_inventory", {
    title: "Read the whole inventory", annotations: RO,
    description: "Everything in Parts Bin in one compact list: every part (ID, name, value, package, maker, part number, Original IDs, quantity, stock state, where it is), compartments, projects, open orders, tasks and events. Use it for broad questions (what can I build, what do I have for X, plan a project) instead of many searches.",
    inputSchema: z.object({ includeArchived: z.boolean().optional() })
  }, guard(async a => {
    const d = loadInventory();
    return out(compactInventory(d, a.includeArchived));
  }));
  server.registerResource("Parts Bin inventory", "partsbin://inventory", { description: "Your whole Parts Bin inventory (the same file the connector reads, without photos or private settings). Attach it to a chat to give Claude all of it at once.", mimeType: "application/json" },
    async uri => { let text; try { text = JSON.stringify(compactInventory(loadInventory(), false), null, 1); } catch (e) { text = JSON.stringify({ error: e.message }); } return { contents: [{ uri: uri.href || String(uri), mimeType: "application/json", text }] }; });

  /* ---- overview (plain answer). The four pop-up tools (show_inventory_overview, show_parts,
     show_bom_check, show_compartment) were removed 16 Oct 2026 at the owner's request: Claude's chat
     no longer draws pop-ups. The overview is kept as this plain command; the BOM check is check_bom;
     search_parts and compartment_contents cover the other two. views.js stays in the file set only
     because installed loaders check that it is there; nothing uses it. ---- */
  server.registerTool("inventory_overview", {
    title: "Inventory overview", annotations: RO,
    description: "Summary of the whole inventory: parts and units, stock health (in / low / out), parts by type, busiest compartments, stock value (unless hidden in Parts Bin) and what needs restocking. Use when the user asks for an overview or a summary of their stock.",
    inputSchema: z.object({})
  }, guard(async () => {
    const d = loadInventory();
    const health = { in: 0, low: 0, out: 0 }; d.parts.forEach(p => health[p.stock] = (health[p.stock] || 0) + 1);
    const byT = {}; d.parts.forEach(p => { const k = p.typeLabel || p.type; byT[k] = (byT[k] || 0) + 1; });
    const byC = {}; d.parts.forEach(p => { if (p.compartment) byC[p.compartment.name] = (byC[p.compartment.name] || 0) + 1; });
    const units = d.parts.reduce((s, p) => s + (Number(p.qty) || 0), 0);
    const value = d.parts.reduce((s, p) => s + (Number(p.qty) || 0) * (Number(p.price) || 0), 0);
    const showValue = !(d.display && d.display.showValue === false);
    return out({ exportedAt: d.exportedAt, parts: d.parts.length, units, value: showValue ? (d.currency || "$") + value.toFixed(2) : "hidden in Parts Bin", health,
      byType: Object.entries(byT).sort((x, y) => y[1] - x[1]).map(([label, count]) => ({ label, count })),
      byCompartment: Object.entries(byC).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([name, count]) => ({ name, count })),
      needsRestocking: d.parts.filter(p => p.stock !== "in").sort((x, y) => x.qty - y.qty).slice(0, 100).map(p => ({ partId: p.partId, name: p.name, qty: p.qty, low: p.low })),
      needsRestockingCount: health.low + health.out, note: "needsRestocking lists every low and out-of-stock part (low " + health.low + " + out " + health.out + "), smallest stock first." });
  }));

  /* ---- visuals in the chat (MCP Apps): removed 16 Oct 2026, back 10 Dec 2026 ---- */
  const VIEW = "ui://parts-bin/view";
  let viewHtml = null;
  registerAppResource(server, "Parts Bin view", VIEW, { description: "Parts Bin pop-ups: inventory overview, part cards, BOM check table, compartment map" }, async () => {
    if (!viewHtml) viewHtml = buildViewHtml(deps.appsClientSource);
    return { contents: [{ uri: VIEW, mimeType: RESOURCE_MIME_TYPE, text: viewHtml, _meta: { ui: { prefersBorder: true } } }] };
  });
  const UI = { ui: { resourceUri: VIEW } };
  const both = (text, sc) => ({ content: [{ type: "text", text }], structuredContent: sc });

  registerAppTool(server, "show_inventory_overview", {
    title: "Show inventory overview", annotations: RO, _meta: UI,
    description: "Visual dashboard of the whole inventory: parts and units, stock health (in / low / out), parts by type, busiest compartments, and what needs restocking. Use when the user asks for an overview, a summary, or to see their stock.",
    inputSchema: z.object({})
  }, guard(async () => {
    const d = loadInventory();
    const health = { in: 0, low: 0, out: 0 }; d.parts.forEach(p => health[p.stock] = (health[p.stock] || 0) + 1);
    const byT = {}; d.parts.forEach(p => { const k = p.typeLabel || p.type; byT[k] = (byT[k] || 0) + 1; });
    const byC = {}; d.parts.forEach(p => { if (p.compartment) byC[p.compartment.name] = (byC[p.compartment.name] || 0) + 1; });
    const units = d.parts.reduce((s, p) => s + (Number(p.qty) || 0), 0);
    const value = d.parts.reduce((s, p) => s + (Number(p.qty) || 0) * (Number(p.price) || 0), 0);
    const showValue = !(d.display && d.display.showValue === false);
    const sc = { view: "overview", exportedAt: d.exportedAt, parts: d.parts.length, units, value: showValue ? (d.currency || "$") + value.toFixed(2) : null, health,
      byType: Object.entries(byT).sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count })),
      byCompartment: Object.entries(byC).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count })),
      lowList: d.parts.filter(p => p.stock !== "in").sort((a, b) => a.qty - b.qty).slice(0, 8).map(p => ({ partId: p.partId, name: p.name, qty: p.qty, low: p.low })) };
    return both(`${sc.parts} parts, ${units} units; ${health.in} in stock, ${health.low} low, ${health.out} out${sc.value ? "; stock value " + sc.value : ""}.`, sc);
  }));

  registerAppTool(server, "show_parts", {
    title: "Show parts as cards", annotations: RO, _meta: UI,
    description: "Visual cards for parts (quantity, stock colour, compartment and cell, value, package, part numbers). Same filters as search_parts. Use when the user wants to see a few parts, not for every lookup.",
    inputSchema: z.object({ text: z.string().optional(), value: z.string().optional(), package: z.string().optional(), brand: z.string().optional(), company: z.string().optional(), inStockOnly: z.boolean().optional(), stock: z.enum(["low", "out", "low_or_out"]).optional(), partIds: z.array(z.string()).optional().describe("Show exactly these part IDs"), title: z.string().optional(), limit: z.number().int().min(1).max(24).optional() })
  }, guard(async a => {
    const d = loadInventory();
    let list = a.partIds && a.partIds.length ? a.partIds.map(id => findPart(d, id)).filter(Boolean) : filterParts(d, a);
    if (a.stock) list = list.filter(p => a.stock === "low_or_out" ? p.stock !== "in" : p.stock === a.stock);
    const shown = list.slice(0, a.limit || 12);
    return both(`${list.length} part(s): ` + shown.map(p => `${p.partId} ${p.name} (qty ${p.qty}, ${whereText(p)})`).join("; "), { view: "parts", title: a.title || "Parts", found: list.length, shown: shown.length, parts: shown });
  }));

  registerAppTool(server, "show_bom_check", {
    title: "Show a BOM check", annotations: RO, _meta: UI,
    description: "Visual table of a BOM check (have / short / missing per line, match method, where each part is). Same input as check_bom. Use for BOMs with several lines or when the user asks to see the result.",
    inputSchema: z.object({ rows: z.array(z.object({ designator: z.string().optional(), value: z.string().optional(), package: z.string().optional(), mpn: z.string().optional(), lcsc: z.string().optional(), name: z.string().optional(), qty: z.number().optional() })).optional(), csv: z.string().optional(), boards: z.number().int().min(1).max(10000).optional() })
  }, guard(async a => {
    const d = loadInventory();
    const rows = a.rows && a.rows.length ? a.rows : (a.csv ? csvToRows(a.csv) : null);
    if (!rows || !rows.length) return fail("Send the BOM as rows or csv.");
    const lines = M.checkBom(rows, d.parts, { boards: a.boards || 1 }).map(l => ({ ...l, where: l.partId ? whereText(d.parts.find(p => p.partId === l.partId)) : "" }));
    const summary = { lines: lines.length, have: lines.filter(l => l.status === "have").length, short: lines.filter(l => l.status === "short").length, missing: lines.filter(l => l.status === "missing").length };
    return both(`BOM: ${summary.have} have, ${summary.short} short, ${summary.missing} missing of ${summary.lines} lines. ` + lines.filter(l => l.status !== "have").map(l => `${l.designator || l.line} ${l.name || l.mpn || l.value || l.originalId}: ${l.status}${l.shortBy ? " by " + l.shortBy : ""}`).join("; "), { view: "bom", boards: a.boards || 1, summary, lines });
  }));

  registerAppTool(server, "show_compartment", {
    title: "Show a compartment map", annotations: RO, _meta: UI,
    description: "Visual map of one compartment (drawer cabinet, shelf…) with its cells, and the given part(s) highlighted. Give a compartment, or a part and its compartment is found. Use when a picture makes 'where is it' clearer.",
    inputSchema: z.object({ compartment: z.string().optional(), part: z.string().optional().describe("Part ID, Original ID, MPN or name to highlight") })
  }, guard(async a => {
    const d = loadInventory();
    let target = a.part ? (findPart(d, a.part) || d.parts.find(p => textMatch(p, a.part))) : null;
    let c = null;
    if (a.compartment) { const r = cname(a.compartment); c = findComp(d, a.compartment) || d.compartments.find(x => cname(x.name).includes(r)); }
    if (!c && target && target.compartment) c = d.compartments.find(x => x.id === target.compartment.id);
    if (!c) return fail(target ? `${target.partId} ${target.name} isn't in a compartment (${whereText(target)}).` : "Say which compartment, or a part that is in one.");
    const inIt = d.parts.filter(p => p.compartment && p.compartment.id === c.id);
    const partsById = {}; inIt.forEach(p => partsById[p.partId] = { partId: p.partId, name: p.name, qty: p.qty });
    const highlight = target ? [target.partId] : [];
    return both(`${c.name}: ${inIt.length} part(s)` + (target ? `; ${target.partId} ${target.name} is at ${whereText(target)}` : ""),
      { view: "compartment", compartment: { name: c.name, kind: c.kind, mode: c.mode, rows: c.rows, cols: c.cols, sections: c.sections || 1, cells: c.cells }, parts: partsById, highlight, loose: inIt.filter(p => !p.compartment.cell).map(p => partsById[p.partId]) });
  }));

  /* ---- changes: requests that Parts Bin applies ---- */
  const partFields = {
    name: z.string().optional(), value: z.string().optional(), package: z.string().optional(), mfr: z.string().optional().describe("Manufacturer"),
    mpn: z.string().optional(), originalId: z.string().optional().describe("Original ID / LCSC-style number"), notes: z.string().optional(),
    buyLink: z.string().optional(), barcode: z.string().optional(), qty: z.number().int().min(0).optional(), low: z.number().int().min(0).optional().describe("Low-stock alert level"),
    price: z.number().min(0).optional().describe("Price each"), perPack: z.number().int().min(0).optional()
  };
  const tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

  server.registerTool("add_part", {
    title: "Add a part", annotations: ADD,
    description: "Ask Parts Bin to add a new part. If the same part already exists (same Original ID, MPN, or value + package) Parts Bin refuses and names it — use adjust_quantity instead, or set force to add a separate part anyway. Optional compartment (name), cell (label or number) and section (a drawer can hold several parts, one per section; without a section the first empty one is used).",
    inputSchema: z.object({ ...partFields, name: z.string(), type: z.string().optional().describe("components (default), filament, pcbs, screws"), compartment: z.string().optional(), cell: z.string().optional(), section: z.number().int().min(1).max(6).optional().describe("Section inside the cell/drawer, 1 = first"), force: z.boolean().optional() })
  }, guard(async a => changeReply(await sendRequest("add_part", tidy(a)))));

  server.registerTool("update_part", {
    title: "Edit a part", annotations: EDIT,
    description: "Ask Parts Bin to change fields on a part (name, value, package, manufacturer, MPN, Original ID, notes, buy link, barcode, quantity, low-stock level, price). Can also move it at the same time with compartment / cell / section (same rules as move_part). The reply says where the part is. Logged in Parts Bin with Undo.",
    inputSchema: z.object({ partId: z.string(), fields: z.object(partFields).optional(), compartment: z.string().optional(), cell: z.string().optional(), section: z.number().int().min(1).max(6).optional() })
  }, guard(async a => changeReply(await sendRequest("update_part", tidy({ partId: a.partId, fields: tidy(a.fields || {}), compartment: a.compartment, cell: a.cell, section: a.section })))));

  server.registerTool("adjust_quantity", {
    title: "Change stock quantity", annotations: EDIT,
    description: "Set a part's quantity, or add/remove some (delta, e.g. -10 after using ten). Never goes below 0.",
    inputSchema: z.object({ partId: z.string(), set: z.number().int().min(0).optional(), delta: z.number().int().optional() })
  }, guard(async a => (a.set === undefined && a.delta === undefined) ? fail("Send set or delta.") : changeReply(await sendRequest("adjust_quantity", tidy(a)))));

  server.registerTool("move_part", {
    title: "Move a part", annotations: EDIT,
    description: "Move a part to another compartment, optionally a cell, and optionally a section of that cell (one drawer can hold several parts, one per section; without a section the first empty section is used). Also moves a part between sections of the same drawer. Leave compartment empty to take it out of any compartment. Quantities never change. The reply gives the new place, e.g. \"Drawer 6x3 · #14 · section 2\".",
    inputSchema: z.object({ partId: z.string(), compartment: z.string().optional(), cell: z.string().optional(), section: z.number().int().min(1).max(6).optional().describe("Section inside the cell/drawer, 1 = first") })
  }, guard(async a => changeReply(await sendRequest("move_part", tidy(a)))));

  server.registerTool("delete_part", {
    title: "Delete a part (needs the user's OK in Parts Bin)", annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: "Ask to delete a part. Nothing is deleted until the user presses Delete in Parts Bin → Changes by Claude; until then the status is awaiting_confirmation.",
    inputSchema: z.object({ partId: z.string() })
  }, guard(async a => changeReply(await sendRequest("delete_part", a))));

  /* ---- orders + projects (V5.1): same rules as the buttons in Parts Bin ---- */
  const orderLine = z.object({
    name: z.string(), qty: z.number().int().min(1).optional().describe("Default 1"), price: z.number().min(0).optional().describe("Price each"),
    type: z.string().optional().describe("components (default), filament, pcbs, screws"), originalId: z.string().optional().describe("Original ID / LCSC-style number — used to top up the matching part when it arrives"),
    buyLink: z.string().optional(), value: z.string().optional(), package: z.string().optional(), mfr: z.string().optional(), mpn: z.string().optional(),
    compartment: z.string().optional().describe("Where new parts go when it arrives (compartment name)")
  });
  const partQty = z.object({ partId: z.string(), qty: z.number().int().min(1).optional().describe("Default 1") });

  server.registerTool("add_order", {
    title: "Add an order", annotations: ADD,
    description: "Ask Parts Bin to add an incoming order with its product lines. Nothing goes into stock until the order is marked arrived. Tracking numbers can't be set by Claude.",
    inputSchema: z.object({ name: z.string(), expected: z.string().optional().describe("Expected arrival date YYYY-MM-DD"), lines: z.array(orderLine).min(1) })
  }, guard(async a => changeReply(await sendRequest("add_order", tidy(a)))));

  server.registerTool("edit_order", {
    title: "Edit an order", annotations: EDIT,
    description: "Change an order's name, expected date (YYYY-MM-DD, empty to clear), product lines (send the full list you want: each line is matched to the existing line by originalId, then exact name, then position, and only the fields you send change — photos and anything you leave out are kept; a line you leave out of the list is removed; a line that matches nothing is added; only while it hasn't arrived) or archive it. Get ids from list_orders (the order name works too). Logged with Undo.",
    inputSchema: z.object({ id: z.string().describe("Order id or name"), name: z.string().optional(), expected: z.string().optional(), lines: z.array(orderLine).min(1).optional(), archived: z.boolean().optional() })
  }, guard(async a => changeReply(await sendRequest("edit_order", tidy(a)))));

  server.registerTool("mark_order_arrived", {
    title: "Mark an order arrived", annotations: EDIT,
    description: "Tick an order off as arrived, exactly like the Arrived button: every product's quantity is ADDED TO STOCK (matched to an existing part by Original ID, then name; otherwise a new part is created). Only do this when the user says the parcel is here. Undo in Parts Bin takes the stock back out.",
    inputSchema: z.object({ id: z.string().describe("Order id or name") })
  }, guard(async a => changeReply(await sendRequest("mark_order_arrived", tidy(a)))));

  server.registerTool("delete_order", {
    title: "Delete an order (needs the user's OK in Parts Bin)", annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: "Ask to delete an order. It waits for the user's OK in Parts Bin → Changes by Claude. Stock is not changed.",
    inputSchema: z.object({ id: z.string().describe("Order id or name") })
  }, guard(async a => changeReply(await sendRequest("delete_order", tidy(a)))));

  server.registerTool("add_project", {
    title: "Add a project", annotations: ADD,
    description: "Ask Parts Bin to add a project with optional description, location, parts and checklist steps. Like the project editor, parts put in a project are TAKEN OUT OF STOCK (refused if there aren't enough); Undo puts them back.",
    inputSchema: z.object({ name: z.string(), desc: z.string().optional(), location: z.string().optional(), parts: z.array(partQty).optional(), checklist: z.array(z.string()).optional().describe("Steps, in order") })
  }, guard(async a => changeReply(await sendRequest("add_project", tidy(a)))));

  server.registerTool("edit_project", {
    title: "Edit a project", annotations: EDIT,
    description: "Change a project: name, description, location, add parts (taken out of stock), remove parts (put back into stock; leave qty out to remove all of that part), add steps, remove steps (by step number or text), archive. Get ids and step numbers from list_projects (the project name works too). Logged with Undo.",
    inputSchema: z.object({ id: z.string().describe("Project id or name"), name: z.string().optional(), desc: z.string().optional(), location: z.string().optional(),
      addParts: z.array(partQty).optional(), removeParts: z.array(partQty).optional(), addSteps: z.array(z.string()).optional(), removeSteps: z.array(z.union([z.number().int(), z.string()])).optional(), archived: z.boolean().optional() })
  }, guard(async a => changeReply(await sendRequest("edit_project", tidy(a)))));

  server.registerTool("tick_project_step", {
    title: "Tick a project step", annotations: ADD,
    description: "Tick one project checklist step (step) or several at once (steps: [1, 2, 5]) as done, or not done with done:false. Give step numbers (from list_projects) or their text. If every step is done and Auto-archive is on in Parts Bin, the project is archived.",
    inputSchema: z.object({ id: z.string().describe("Project id or name"), step: z.union([z.number().int().min(1), z.string()]).optional(), steps: z.array(z.union([z.number().int().min(1), z.string()])).optional().describe("Several steps in one go"), done: z.boolean().optional() })
  }, guard(async a => changeReply(await sendRequest("tick_project_step", tidy(a)))));

  server.registerTool("delete_project", {
    title: "Delete a project (needs the user's OK in Parts Bin)", annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: "Ask to delete a project. It waits for the user's OK in Parts Bin → Changes by Claude; when confirmed, the project's parts go back into stock (like the app's Delete).",
    inputSchema: z.object({ id: z.string().describe("Project id or name") })
  }, guard(async a => changeReply(await sendRequest("delete_project", tidy(a)))));

  /* ---- compartments, labels, and many changes at once (V5.1) ---- */
  server.registerTool("add_compartment", {
    title: "Add a compartment", annotations: ADD,
    description: "Ask Parts Bin to add a storage compartment: a drawer cabinet (exact positions, default 2 sections per drawer), shelf, drawer, box, bin, bag, rack or a custom kind. Advanced mode = parts go in exact cells; simple = parts are just 'in' it.",
    inputSchema: z.object({ name: z.string(), kind: z.string().optional().describe("cabinet (default), shelf, drawer, box, bin, bag, rack or your own word"), mode: z.enum(["advanced", "simple"]).optional(),
      rows: z.number().int().min(1).max(20).optional(), cols: z.number().int().min(1).max(20).optional(), sections: z.number().int().min(1).max(6).optional().describe("Sections in each cell/drawer"), location: z.string().optional().describe("Where the unit itself is, e.g. Workshop"), vertical: z.boolean().optional().describe("Tall slots side by side") })
  }, guard(async a => changeReply(await sendRequest("add_compartment", tidy(a)))));

  server.registerTool("edit_compartment", {
    title: "Edit a compartment", annotations: EDIT,
    description: "Rename a compartment, change where it is, change how many sections each drawer has (parts in removed sections move to the last one), or label cells (cellLabels: [{cell: 14, label: 'OLEDs'}]). Size changes are done in the app. Logged with Undo.",
    inputSchema: z.object({ id: z.string().describe("Compartment id or name"), name: z.string().optional(), location: z.string().optional(), sections: z.number().int().min(1).max(6).optional(),
      cellLabels: z.array(z.object({ cell: z.union([z.number().int().min(1), z.string()]), label: z.string() })).optional() })
  }, guard(async a => changeReply(await sendRequest("edit_compartment", tidy(a)))));

  server.registerTool("delete_compartment", {
    title: "Delete a compartment (needs the user's OK in Parts Bin)", annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: "Ask to delete a compartment. Parts Bin shows the user a pop-up; nothing happens until they say yes. Parts inside lose their location but stay in the inventory.",
    inputSchema: z.object({ id: z.string().describe("Compartment id or name") })
  }, guard(async a => changeReply(await sendRequest("delete_compartment", tidy(a)))));

  server.registerTool("print_labels", {
    title: "Print barcode labels (needs the user's OK in Parts Bin)", annotations: ADD,
    description: "Ask Parts Bin to print barcode labels for some parts. Parts Bin shows the user a pop-up; if they say Print, the normal print dialog opens. Sizes: xs, sm, md, lg (default = the user's usual size).",
    inputSchema: z.object({ parts: z.array(z.string()).min(1).describe("Part IDs, e.g. ['C-0010','C-0045']"), size: z.enum(["xs", "sm", "md", "lg"]).optional(), copies: z.number().int().min(1).max(50).optional() })
  }, guard(async a => changeReply(await sendRequest("print_labels", tidy(a)))));

  const CHANGE_OPS = ["add_part", "update_part", "adjust_quantity", "move_part", "delete_part", "add_task", "edit_task", "complete_task", "delete_task", "add_event", "edit_event", "delete_event",
    "add_order", "edit_order", "mark_order_arrived", "delete_order", "add_project", "edit_project", "tick_project_step", "delete_project", "add_compartment", "edit_compartment", "delete_compartment", "print_labels"];
  server.registerTool("batch_changes", {
    title: "Make several changes at once", annotations: EDIT,
    description: "Send up to 100 changes to Parts Bin in ONE call instead of one call each — use this whenever you have more than one change (e.g. tick several steps across projects, adjust many quantities, add several parts). Each item is {op, args} where op is a change tool's name and args are exactly that tool's arguments. They are applied in order, each logged on its own with Undo; deletes and printing still wait for the user's OK. The reply lists the result of every item.",
    inputSchema: z.object({ changes: z.array(z.object({ op: z.enum(CHANGE_OPS), args: z.record(z.string(), z.any()) })).min(1).max(100) })
  }, guard(async a => {
    const r = await sendRequest("batch", { changes: a.changes.map(c => ({ op: c.op, args: tidy(c.op === "update_part" ? { ...c.args, fields: tidy((c.args || {}).fields || {}) } : (c.args || {})) })) }, 20000);
    return r.status === "rejected" ? fail("Parts Bin said no: " + r.message + (r.data && r.data.results ? "\n" + JSON.stringify(r.data.results, null, 1) : "")) : out(r);
  }));

  const stepRef = z.union([z.number().int().min(1), z.string()]);
  server.registerTool("add_task", {
    title: "Add a daily task", annotations: ADD,
    description: "Add a task to Parts Bin's Daily tasks (limits: 300 a day, 500 weekly routines). With a date (YYYY-MM-DD) it is scheduled for that day; repeat 'weekly' makes it a weekly routine. Give steps to make ONE task with a checklist (better than a separate task for every step).",
    inputSchema: z.object({ text: z.string(), date: z.string().optional(), repeat: z.enum(["weekly", ""]).optional(), steps: z.array(z.string()).max(100).optional().describe("Checklist items, in order") })
  }, guard(async a => changeReply(await sendRequest("add_task", tidy(a)))));

  server.registerTool("edit_task", {
    title: "Edit a task", annotations: EDIT,
    description: "Change a task's text, date (YYYY-MM-DD; a new date reschedules it), repeat, status (missed = not done, stopped = never reschedule but keep saved, open = back to normal) or stopRepeat (a weekly routine stops after this week), and its checklist: addSteps (new items at the end), renameSteps, removeSteps, stepOrder (every existing item in the new order). Name an item by its id, number (1 = first) or text, from list_tasks; numbers mean the list as it is before this call. Other changes apply at once; REMOVING items waits for the user's OK in Parts Bin. Logged with Undo. Get ids from list_tasks.",
    inputSchema: z.object({ id: z.string(), text: z.string().optional(), date: z.string().optional(), repeat: z.enum(["weekly", ""]).optional(), status: z.enum(["open", "missed", "stopped"]).optional(), stopRepeat: z.boolean().optional(),
      addSteps: z.array(z.string()).max(100).optional(), renameSteps: z.array(z.object({ step: stepRef, text: z.string() })).optional(),
      removeSteps: z.array(stepRef).optional(), stepOrder: z.array(stepRef).optional() })
  }, guard(async a => changeReply(await sendRequest("edit_task", tidy(a)))));

  server.registerTool("complete_task", {
    title: "Tick off a task or checklist items", annotations: ADD,
    description: "Mark a task done (or not done with done:false). To tick or untick single checklist items instead, give step (one) or steps (several) by id, number or text; ticking the last item ticks the task and unticking an item reopens it. Ticking a weekly routine books next week's.",
    inputSchema: z.object({ id: z.string(), done: z.boolean().optional(), step: stepRef.optional(), steps: z.array(stepRef).optional().describe("Several items in one go") })
  }, guard(async a => changeReply(await sendRequest("complete_task", tidy(a)))));

  server.registerTool("delete_task", {
    title: "Delete a task (needs the user's OK in Parts Bin)", annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: "Ask to delete a task. It waits for the user's OK in Parts Bin → Changes by Claude.",
    inputSchema: z.object({ id: z.string() })
  }, guard(async a => changeReply(await sendRequest("delete_task", a))));

  server.registerTool("add_event", {
    title: "Add a calendar event", annotations: ADD,
    description: "Add an event to Parts Bin's calendar (date YYYY-MM-DD, optional 24-hour time HH:MM, optional note). Set repeat to 'daily', 'weekly' or 'monthly' to make a recurring event that starts on that date (omit or '' for a one-off). Set color (blue, green, yellow, orange, red, purple, pink, teal, grey) to group events, e.g. red for public holidays; omit for the usual blue. Reuse the colour the user already uses for that kind of event (list_tasks shows each event's color).",
    inputSchema: z.object({ date: z.string(), title: z.string(), time: z.string().optional(), note: z.string().optional(), repeat: z.enum(["daily", "weekly", "monthly", ""]).optional(), color: z.enum(["blue", "green", "yellow", "orange", "red", "purple", "pink", "teal", "grey", ""]).optional() })
  }, guard(async a => changeReply(await sendRequest("add_event", tidy(a)))));

  server.registerTool("edit_event", {
    title: "Edit a calendar event", annotations: EDIT,
    description: "Change an event's title, date, time, note, color ('' = the usual blue) or repeat ('daily', 'weekly', 'monthly', or '' to stop repeating). On a repeating event this changes the whole series (date = the series' first day). Get ids from list_tasks.",
    inputSchema: z.object({ id: z.string(), title: z.string().optional(), date: z.string().optional(), time: z.string().optional(), note: z.string().optional(), repeat: z.enum(["daily", "weekly", "monthly", ""]).optional(), color: z.enum(["blue", "green", "yellow", "orange", "red", "purple", "pink", "teal", "grey", ""]).optional() })
  }, guard(async a => changeReply(await sendRequest("edit_event", tidy(a)))));

  server.registerTool("delete_event", {
    title: "Delete a calendar event (needs the user's OK in Parts Bin)", annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: "Ask to delete an event. For a repeating event this deletes the whole series. It waits for the user's OK in Parts Bin → Changes by Claude.",
    inputSchema: z.object({ id: z.string() })
  }, guard(async a => changeReply(await sendRequest("delete_event", a))));

  /* Which connector code is running (the copy Parts Bin delivered, or the one built into the installed connector). */
  server.registerTool("log_print", {
    title: "Take a print off a filament spool", annotations: EDIT,
    description: "Subtract the grams a print used from the spool that is in use (or the given spool number). Only that spool changes. If it holds less than that, nothing changes and you are told: ask the user, then send useNextSpool:true to take the rest from the next spool. An emptied spool lowers the quantity by 1. Logged with Undo.",
    inputSchema: z.object({ partId: z.string(), grams: z.number().positive(), spool: z.number().int().min(1).optional(), useNextSpool: z.boolean().optional() })
  }, guard(async a => changeReply(await sendRequest("log_print", tidy(a)))));

  server.registerTool("set_spool", {
    title: "Set a filament spool", annotations: EDIT,
    description: "Correct how many grams are left on one spool, or choose the spool in use. Without `spool` it means the one in use. Other spools never change. Spool numbers come from get_part (filament.spools). Logged with Undo.",
    inputSchema: z.object({ partId: z.string(), spool: z.number().int().min(1).optional(), grams: z.number().min(0).optional(), inUse: z.boolean().optional() })
  }, guard(async a => changeReply(await sendRequest("set_spool", tidy(a)))));

  server.registerTool("connector_status", {
    title: "Parts Bin connector status", annotations: RO,
    description: "Which version of the Parts Bin connector code is running and where it came from: the copy Parts Bin delivers (updates itself with the app) or the copy built into the installed connector (used when Parts Bin's copy is missing or broken). Use when the user asks whether the connector is up to date or working.",
    inputSchema: z.object({})
  }, guard(async () => {
    const L = deps.loaderInfo || {};
    let app = null; try { const d = loadInventory(); app = d.appVersion || null; } catch { }
    return out({ codeVersion: CORE_VERSION, source: L.source === "app" ? "Parts Bin's copy (updates with the app)" : "built into the installed connector", fallbackReason: L.reason || undefined, installedConnector: L.loaderVersion, partsBinApp: app || "not sharing right now" });
  }));

  server.registerTool("get_change_status", {
    title: "Check a change request", annotations: RO,
    description: "What happened to an earlier change request (queued, applied, rejected, or awaiting the user's confirmation).",
    inputSchema: z.object({ id: z.string() })
  }, guard(async a => {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(a.id)) return fail("That isn't a request id.");
    const dir = claudeDir();
    const r = readJson(join(dir, "results", a.id + ".json"));
    if (r) return out(r);
    if (existsSync(join(dir, "inbox", a.id + ".json"))) return out({ id: a.id, status: "queued", message: appAlive() ? "Parts Bin hasn't picked it up yet." : "Waiting for Parts Bin to open." });
    return fail("No request with that id (results are kept for 7 days).");
  }));

  return server;
}
