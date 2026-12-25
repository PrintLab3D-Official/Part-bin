/* Parts Bin connector — end-to-end tests over real stdio JSON-RPC (no test deps).
   Uses a temporary folder as the "Parts Bin" shared folder (PARTSBIN_DIR) and a tiny
   stand-in for the app that answers change requests, so every tool is exercised.
   Run: npm test   (inside connector/) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, readdirSync, readFileSync, unlinkSync, existsSync, rmSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../server/index.js", import.meta.url));
export function startClient(dir, entry = SERVER) {
  const p = spawn(process.execPath, [entry], { env: { ...process.env, PARTSBIN_DIR: dir }, stdio: ["pipe", "pipe", "pipe"] });
  let buf = "", n = 0; const waiting = new Map(); let stderr = "";
  p.stderr.on("data", d => stderr += d);
  p.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; const m = JSON.parse(line); if (m.id != null && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } } });
  const rpc = (method, params) => new Promise((res, rej) => { const id = ++n; waiting.set(id, res); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); setTimeout(() => rej(new Error("timeout " + method + " " + stderr)), 20000); });
  const call = async (name, args = {}) => { const r = await rpc("tools/call", { name, arguments: args }); if (r.error) throw new Error(JSON.stringify(r.error)); const t = r.result.content[0].text; let j = null; try { j = JSON.parse(t); } catch { } return { isError: !!r.result.isError, text: t, json: j }; };
  const init = async () => { const r = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } }); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n"); return r; };
  return { p, rpc, call, init, close: () => p.kill(), stderr: () => stderr };
}

const INV = {
  schema: 1, app: "Parts Bin", appVersion: "5.0.0", exportedAt: new Date().toISOString(), currency: "$",
  parts: [
    { partId: "C-0001", type: "components", typeLabel: "component", name: "10k resistor 0603", value: "", package: "", mfr: "", mpn: "", originalId: "C25804", barcode: "", qty: 500, low: 50, stock: "in", compartment: { id: "cA", name: "Resistor cabinet", cell: "10k" }, location: "", price: 0.002, perPack: 0, buyLink: "", notes: "" },
    { partId: "C-0002", type: "components", typeLabel: "component", name: "Cap", value: "100nF", package: "C0402", mfr: "Samsung", mpn: "CL05B104KO5NNNC", originalId: "C1525", barcode: "", qty: 8, low: 10, stock: "low", compartment: { id: "cB", name: "Cap drawer", cell: null }, location: "", price: 0, perPack: 0, buyLink: "", notes: "X7R" },
    { partId: "C-0003", type: "components", typeLabel: "component", name: "AMS1117-3.3 LDO", value: "", package: "SOT-223", mfr: "AMS", mpn: "AMS1117-3.3", originalId: "", barcode: "", qty: 0, low: 0, stock: "out", compartment: null, location: "Shelf", price: 0, perPack: 0, buyLink: "", notes: "" },
  ],
  compartments: [{ id: "cA", name: "Resistor cabinet", kind: "cabinet", mode: "advanced", rows: 2, cols: 2, location: "", cells: [{ index: 1, label: "10k", partId: "C-0001" }], simpleParts: [] }, { id: "cB", name: "Cap drawer", kind: "drawer", mode: "simple", rows: 1, cols: 1, location: "", cells: [], simpleParts: ["C-0002"] }],
  projects: [{ id: "p1", name: "Clock", desc: "", location: "", archived: false, parts: [{ partId: "C-0001", name: "10k", qtyNeeded: 4, qtyHave: 500 }], checklist: [{ text: "solder", done: false }] }],
  orders: [{ id: "o1", name: "Restock", status: "pending", expected: "2026-10-10", created: "", arrivedAt: "", archived: false, lines: [{ name: "LED", type: "components", qty: 5, price: 0, originalId: "C2286", value: "", package: "", mfr: "", mpn: "", compartment: "" }] }],
  tasks: [{ id: "t1", text: "Order caps", done: false, date: "2026-10-01", repeat: "" }],
  events: [{ id: "e1", date: "2026-10-05", time: "09:30", title: "Board order", note: "" }, { id: "e2", date: "2026-10-21", time: "18:00", title: "Weekly class", note: "", repeat: "weekly" }, { id: "e3", date: "2026-01-31", title: "Rent", note: "", repeat: "monthly" }],
};

/* Stand-in for the app: answers every inbox request. */
function fakeApp(dir, answer) {
  const t = setInterval(() => {
    const inbox = join(dir, "inbox"); if (!existsSync(inbox)) return;
    for (const n of readdirSync(inbox).filter(n => n.endsWith(".json"))) {
      const req = JSON.parse(readFileSync(join(inbox, n), "utf8")); unlinkSync(join(inbox, n));
      mkdirSync(join(dir, "results"), { recursive: true });
      writeFileSync(join(dir, "results", req.id + ".json"), JSON.stringify({ id: req.id, ...answer(req) }));
    }
    writeFileSync(join(dir, "alive.json"), JSON.stringify({ ts: Date.now() }));
  }, 100);
  return () => clearInterval(t);
}

test("connector end to end", async t => {
  const dir = mkdtempSync(join(tmpdir(), "pb-conn-"));
  const c = startClient(dir);
  try {
    const init = await c.init();
    assert.equal(init.result.serverInfo.name, "parts-bin");
    const tools = (await c.rpc("tools/list", {})).result.tools;
    const names = tools.map(x => x.name).sort();
    assert.deepEqual(names, ["add_compartment", "add_event", "add_order", "add_part", "add_project", "add_task", "adjust_quantity", "batch_changes", "check_bom", "compartment_contents", "complete_task", "connector_status", "delete_compartment", "delete_event", "delete_order", "delete_part", "delete_project", "delete_task", "edit_compartment", "edit_event", "edit_order", "edit_project", "edit_task", "get_change_status", "get_inventory", "get_part", "inventory_overview", "list_compartments", "list_orders", "list_projects", "list_tasks", "log_print", "low_stock", "mark_order_arrived", "move_part", "print_labels", "search_parts", "set_spool", "show_bom_check", "show_compartment", "show_inventory_overview", "show_parts", "tick_project_step", "update_part", "where_is"]);
    assert.deepEqual(tools.filter(x => x._meta && x._meta.ui).map(x => x.name).sort(), ["show_bom_check", "show_compartment", "show_inventory_overview", "show_parts"], "the four visual tools");
    assert.ok(!tools.find(x => x.name === "search_parts")._meta, "plain lookups have no pop-up");
    assert.equal(tools.find(x => x.name === "search_parts").annotations.readOnlyHint, true);
    assert.equal(tools.find(x => x.name === "delete_part").annotations.destructiveHint, true);

    await t.test("file missing = clear 'turn it on' message", async () => {
      const r = await c.call("search_parts", { text: "10k" });
      assert.ok(r.isError); assert.match(r.text, /Allow Claude connection/);
      const w = await c.call("add_task", { text: "x" });
      assert.ok(w.isError); assert.match(w.text, /Allow Claude connection/);
    });

    writeFileSync(join(dir, "inventory.json"), JSON.stringify(INV));

    await t.test("read tools", async () => {
      let r = await c.call("search_parts", { text: "10k" }); assert.equal(r.json.found, 1);
      r = await c.call("search_parts", { value: "0.1uF", package: "0402" }); assert.equal(r.json.parts[0].partId, "C-0002");
      r = await c.call("search_parts", { brand: "sams" }); assert.equal(r.json.found, 1);
      r = await c.call("search_parts", { inStockOnly: true }); assert.equal(r.json.found, 2);
      r = await c.call("get_part", { part: "C25804" }); assert.equal(r.json.partId, "C-0001"); assert.equal(r.json.usedInProjects[0].project, "Clock");
      r = await c.call("get_part", { part: "nope" }); assert.ok(r.isError);
      r = await c.call("where_is", { part: "AMS1117" }); assert.equal(r.json[0].where, "Shelf");
      r = await c.call("compartment_contents", { compartment: "resistor" }); assert.equal(r.json.parts[0].cell, "10k");
      r = await c.call("low_stock", {}); assert.deepEqual(r.json.parts.map(p => p.partId).sort(), ["C-0002", "C-0003"]);
      r = await c.call("list_projects", {}); assert.equal(r.json[0].name, "Clock");
      r = await c.call("list_orders", { status: "pending" }); assert.equal(r.json.length, 1); assert.ok(!("tracking" in r.json[0]));
      r = await c.call("list_compartments", {}); assert.equal(r.json.length, 2);
      r = await c.call("list_tasks", {}); assert.equal(r.json.tasks.length, 1); assert.equal(r.json.events.length, 3);
      /* recurring events: a weekly event made on 2026-10-21 shows on 28 Oct and 4 Nov, not on other days or before its start */
      r = await c.call("list_tasks", { from: "2026-10-01", to: "2026-11-10" });
      assert.deepEqual(r.json.events.filter(e => e.title === "Weekly class").map(e => e.date), ["2026-10-21", "2026-10-28", "2026-11-04"]);
      assert.ok(r.json.events.filter(e => e.title === "Weekly class").every(e => e.id === "e2" && e.seriesDate === "2026-10-21" && e.time === "18:00"));
      assert.deepEqual(r.json.events.filter(e => e.title === "Board order").map(e => e.date), ["2026-10-05"]);
      assert.deepEqual(r.json.events.filter(e => e.title === "Rent").map(e => e.date), ["2026-10-31"]);   /* monthly keeps the 31st, shorter months use their last day */
      r = await c.call("list_tasks", { from: "2026-02-01", to: "2026-03-05" });
      assert.deepEqual(r.json.events.filter(e => e.title === "Rent").map(e => e.date), ["2026-02-28"]);
      assert.equal(r.json.events.filter(e => e.title === "Weekly class").length, 0);
    });

    await t.test("drawer sections (V5.1): two parts in one cell", async () => {
      const inv2 = JSON.parse(JSON.stringify(INV));
      inv2.parts[0].compartment = { ...inv2.parts[0].compartment, section: 1, sections: 2, where: "Resistor cabinet · 10k · section 1" };
      inv2.parts.push({ ...inv2.parts[0], partId: "C-0004", name: "OLED white", originalId: "", qty: 5, compartment: { id: "cA", name: "Resistor cabinet", cell: "10k", section: 2, sections: 2, where: "Resistor cabinet · 10k · section 2" } });
      inv2.compartments[0] = { ...inv2.compartments[0], name: "Resistor  cabinet", sections: 2, cells: [{ index: 1, label: "10k", partId: "C-0001", parts: [{ partId: "C-0001", section: 1 }, { partId: "C-0004", section: 2 }] }] };
      writeFileSync(join(dir, "inventory.json"), JSON.stringify(inv2));
      try {
        let r = await c.call("where_is", { part: "C-0004" });
        assert.equal(r.json[0].where, "Resistor cabinet · 10k · section 2"); assert.equal(r.json[0].section, 2); assert.equal(r.json[0].cell, "10k");
        assert.deepEqual(r.json[0].sharedWith.map(x => [x.partId, x.section]), [["C-0001", 1]]);
        r = await c.call("compartment_contents", { compartment: "resistor cabinet" }); /* one space finds the two-space name */
        assert.equal(r.json.sectionsPerCell, 2); assert.equal(r.json.cells[0].parts.length, 2); assert.equal(r.json.parts.find(p => p.partId === "C-0004").section, 2);
        r = await c.call("get_part", { part: "C-0004" }); assert.equal(r.json.section, 2); assert.equal(r.json.qty, 5); assert.equal(r.json.compartment.id, "cA");
        r = await c.call("search_parts", { text: "OLED" }); assert.equal(r.json.parts[0].section, 2); assert.match(r.json.parts[0].where, /section 2$/);
        r = await c.call("list_compartments", {}); assert.deepEqual(r.json[0].cellsWithSeveralParts, ["10k"]);
      } finally { writeFileSync(join(dir, "inventory.json"), JSON.stringify(INV)); }
      /* An older app export (no section fields) still reads as section 1, with no "section" in the text. */
      const r = await c.call("where_is", { part: "C-0001" }); assert.equal(r.json[0].where, "Resistor cabinet · 10k"); assert.equal(r.json[0].section, 1);
    });

    await t.test("overview, whole-inventory and visual tools", async () => {
      const res = (await c.rpc("resources/list", {})).result.resources.map(r => r.uri).sort();
      assert.deepEqual(res, ["partsbin://inventory", "ui://parts-bin/view"]);
      const view = (await c.rpc("resources/read", { uri: "ui://parts-bin/view" })).result.contents[0].text;
      assert.match(view, /<style>/); assert.doesNotMatch(view, /https?:\/\/[^"' ]+\.(js|css|woff)/, "the view loads nothing from the internet");
      for (const t of ["show_inventory_overview", "show_parts"]) assert.equal((await c.call(t, {})).isError, false, t);
      assert.equal((await c.call("show_compartment", { compartment: "Cap drawer" })).isError, false);
      assert.equal((await c.call("show_bom_check", { rows: [{ lcsc: "C25804", qty: 1 }] })).isError, false);
      const inv = JSON.parse((await c.rpc("resources/read", { uri: "partsbin://inventory" })).result.contents[0].text); assert.equal(inv.parts.length, 3);
      const o = await c.call("inventory_overview", {});
      assert.deepEqual(o.json.health, { in: 1, low: 1, out: 1 }); assert.equal(o.json.parts, 3); assert.equal(o.json.needsRestocking.length, 2);
      const g = await c.call("get_inventory", {}); assert.equal(g.json.parts.length, 3); assert.ok(g.json.parts[0].where);
    });

    await t.test("check_bom: rows and csv, method per line", async () => {
      let r = await c.call("check_bom", { rows: [
        { designator: "R1-R4", value: "10k", package: "R0603", qty: 4 },
        { designator: "C1", lcsc: "C1525", qty: 10 },
        { designator: "U1", mpn: "AMS1117-3.3", qty: 1 },
        { designator: "D1", value: "LED red", package: "0805", qty: 2 }], boards: 2 });
      assert.deepEqual(r.json.lines.map(l => [l.status, l.method]), [["have", "value_package"], ["short", "original_id"], ["short", "mpn"], ["missing", "none"]]);
      assert.equal(r.json.lines[1].shortBy, 12);
      const csv = "Designator,Comment,Footprint,LCSC Part #,Quantity\nR1,10k,R0603,,3\nC5,100nF,C0402,,2\n";
      r = await c.call("check_bom", { csv }); assert.deepEqual(r.json.lines.map(l => l.status), ["have", "have"]);
    });

    await t.test("newer schema is reported, not crashed on", async () => {
      writeFileSync(join(dir, "inventory.json"), JSON.stringify({ ...INV, schema: 2, appVersion: "6.0.0" }));
      const r = await c.call("low_stock", {}); assert.ok(r.isError); assert.match(r.text, /newer format/);
      writeFileSync(join(dir, "inventory.json"), JSON.stringify(INV));
    });

    await t.test("edit not allowed: clear message, nothing written", async () => {
      writeFileSync(join(dir, "inventory.json"), JSON.stringify({ ...INV, permissions: { edit: false } }));
      const r = await c.call("add_task", { text: "nope" }); assert.ok(r.isError); assert.match(r.text, /Allow Claude to edit/);
      assert.ok(!existsSync(join(dir, "inbox")) || readdirSync(join(dir, "inbox")).length === 0);
      const s = await c.call("search_parts", { text: "10k" }); assert.equal(s.json.found, 1);
      writeFileSync(join(dir, "inventory.json"), JSON.stringify(INV));
    });

    await t.test("app closed: change is queued", async () => {
      const r = await c.call("add_task", { text: "Queued task" });
      assert.equal(r.json.status, "queued"); assert.match(r.json.message, /isn't open/);
      const inbox = readdirSync(join(dir, "inbox")); assert.equal(inbox.length, 1);
      const s = await c.call("get_change_status", { id: r.json.id }); assert.equal(s.json.status, "queued");
      rmSync(join(dir, "inbox"), { recursive: true });
    });

    await t.test("app open: requests answered", async () => {
      const seen = [];
      const stop = fakeApp(dir, req => { seen.push(req); if (req.op === "delete_part") return { status: "awaiting_confirmation", message: "Waiting" }; if (req.op === "adjust_quantity" && req.args.delta < -1000) return { status: "rejected", message: "below zero" }; return { status: "applied", message: "ok " + req.op }; });
      try {
        for (const [tool, args] of [["add_part", { name: "22uF 0805", value: "22uF", package: "0805", qty: 10 }], ["update_part", { partId: "C-0002", fields: { notes: "X5R" } }], ["adjust_quantity", { partId: "C-0001", delta: -4 }], ["move_part", { partId: "C-0003", compartment: "Cap drawer" }], ["move_part", { partId: "C-0003", compartment: "Resistor cabinet", cell: "10k", section: 2 }], ["update_part", { partId: "C-0003", section: 1 }], ["add_task", { text: "t", date: "2026-10-03" }], ["edit_task", { id: "t1", text: "Order caps now" }], ["complete_task", { id: "t1" }], ["add_event", { date: "2026-10-06", title: "x" }], ["edit_event", { id: "e1", time: "10:00" }], ["delete_task", { id: "t1" }], ["delete_event", { id: "e1" }],
          ["add_order", { name: "Caps", expected: "2026-10-10", lines: [{ name: "100nF 0402", qty: 100, originalId: "C1525" }] }], ["edit_order", { id: "o1", expected: "2026-10-12" }], ["mark_order_arrived", { id: "o1" }], ["delete_order", { id: "o1" }],
          ["add_task", { text: "Phone case", steps: ["Measure", "Print"] }], ["edit_task", { id: "t1", addSteps: ["Sand"], renameSteps: [{ step: 1, text: "Size" }], stepOrder: [2, 1] }], ["complete_task", { id: "t1", step: "Sand", done: false }], ["complete_task", { id: "t1", steps: [1, "s2"] }], ["edit_task", { id: "t1", removeSteps: [1] }],
          ["add_project", { name: "Lamp", parts: [{ partId: "C-0001", qty: 2 }], checklist: ["Print case", "Solder"] }], ["edit_project", { id: "Clock", addParts: [{ partId: "C-0002" }], removeSteps: [1] }], ["tick_project_step", { id: "Clock", step: 1 }], ["tick_project_step", { id: "Clock", steps: [1, 2] }], ["print_labels", { parts: ["C-0001"], size: "sm" }], ["add_compartment", { name: "Box 2", kind: "box" }], ["edit_compartment", { id: "Resistor cabinet", sections: 2, cellLabels: [{ cell: 1, label: "10k" }] }], ["delete_compartment", { id: "Box 2" }],
          ["log_print", { partId: "C-0001", grams: 12.5 }], ["set_spool", { partId: "C-0001", spool: 2, grams: 500, inUse: true }],
          ["batch_changes", { changes: [{ op: "tick_project_step", args: { id: "Clock", step: 1 } }, { op: "update_part", args: { partId: "C-0002", fields: { notes: "batch" } } }] }], ["delete_project", { id: "Clock" }]]) {
          const r = await c.call(tool, args); assert.equal(r.isError, false, tool + " " + r.text); assert.ok(["applied", "awaiting_confirmation"].includes(r.json.status), tool);
        }
        let r = await c.call("delete_part", { partId: "C-0003" }); assert.equal(r.json.status, "awaiting_confirmation");
        const st = await c.call("get_change_status", { id: r.json.id }); assert.equal(st.json.status, "awaiting_confirmation");
        r = await c.call("adjust_quantity", { partId: "C-0001", delta: -5000 }); assert.ok(r.isError); assert.match(r.text, /said no/);
        r = await c.call("adjust_quantity", { partId: "C-0001" }); assert.ok(r.isError);
        assert.equal(seen.find(x => x.op === "update_part").args.fields.notes, "X5R");
        assert.deepEqual(seen.find(x => x.op === "add_task" && x.args.steps).args.steps, ["Measure", "Print"]);
        const et = seen.filter(x => x.op === "edit_task"); const ro = et.find(x => x.args.stepOrder); assert.deepEqual(ro.args.stepOrder, [2, 1]); assert.equal(ro.args.renameSteps[0].text, "Size"); assert.deepEqual(et.at(-1).args.removeSteps, [1]);
        assert.deepEqual(seen.filter(x => x.op === "complete_task").at(-1).args.steps, [1, "s2"]);
        assert.equal(seen.find(x => x.op === "add_order").args.lines[0].originalId, "C1525"); assert.deepEqual(seen.find(x => x.op === "edit_project").args.removeSteps, [1]);
        assert.equal(seen.find(x => x.op === "log_print").args.grams, 12.5); assert.equal(seen.find(x => x.op === "set_spool").args.spool, 2);
        const bt = seen.find(x => x.op === "batch"); assert.equal(bt.args.changes.length, 2); assert.equal(bt.args.changes[1].args.fields.notes, "batch");
        assert.deepEqual(seen.filter(x => x.op === "tick_project_step")[1].args.steps, [1, 2]);
        assert.equal(seen.filter(x => x.op === "move_part")[1].args.section, 2); assert.equal(seen.filter(x => x.op === "update_part")[1].args.section, 1);
      } finally { stop(); }
    });

    await t.test("task checklists are listed with progress", async () => {
      writeFileSync(join(dir, "inventory.json"), JSON.stringify({ ...INV, tasks: [{ id: "t9", text: "Phone case", done: false, date: "", repeat: "", checklist: [{ id: "s1", text: "Measure", done: true }, { id: "s2", text: "Print", done: false }], progress: "1/2" }] }));
      const r = await c.call("list_tasks", {}); assert.equal(r.json.tasks[0].progress, "1/2"); assert.equal(r.json.tasks[0].checklist[1].id, "s2");
      const all = await c.call("get_inventory", {}); assert.match(all.text, /checklist 1\/2/);
      writeFileSync(join(dir, "inventory.json"), JSON.stringify(INV));
    });

    await t.test("weekly tasks are listed on every week, in list_tasks and get_inventory", async () => {
      const now = new Date(), key = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      const day = n => { const d = new Date(now); d.setDate(d.getDate() + n); return key(d); };
      writeFileSync(join(dir, "inventory.json"), JSON.stringify({ ...INV, tasks: [{ id: "w1", text: "Weekly class 6pm", done: false, date: day(7), day: day(7), repeat: "weekly", seriesId: "s", occ: day(7) }], taskSeries: [{ id: "s", text: "Weekly class 6pm", start: day(-14), stoppedOn: "" }] }));
      const r = await c.call("list_tasks", { from: day(0), to: day(28) });
      assert.deepEqual(r.json.tasks.map(x => x.date).sort(), [day(0), day(7), day(14), day(21), day(28)], "today counts as today, the saved week is not doubled");
      const all = await c.call("get_inventory", {}); assert.equal(all.json.tasks.filter(x => x.includes("Weekly class")).length, 5);
      writeFileSync(join(dir, "inventory.json"), JSON.stringify(INV));
    });

    await t.test("no secrets in anything the connector returns", async () => {
      const outs = [];
      for (const [n, a] of [["search_parts", {}], ["list_orders", { status: "all", includeArchived: true }], ["list_projects", { includeArchived: true }], ["list_tasks", { includeDone: true }], ["list_compartments", {}]]) outs.push((await c.call(n, a)).text);
      const all = outs.join("\n");
      for (const bad of ["apiKey", "aiChats", "memory", "instructions", "\"pin\"", "tracking"]) assert.ok(!all.includes(bad), bad);
    });
  } finally { c.close(); rmSync(dir, { recursive: true, force: true }); }
});

/* ---------- self-updating loader (V5.1) ---------- */
const SERVER_DIR = fileURLToPath(new URL("../server/", import.meta.url));
const sha = t => createHash("sha256").update(t).digest("hex");
/* Put a "Parts Bin copy" of the core in <dir>/connector, like the app does. */
function appCopy(dir, { edit = s => s, api = 1, breakHash = false, skip = null } = {}) {
  const cdir = join(dir, "connector"); mkdirSync(join(cdir, "shared"), { recursive: true });
  const files = {};
  for (const f of ["core.js", "views.js", "shared/match.cjs"]) {
    let t = readFileSync(join(SERVER_DIR, f), "utf8"); if (f === "core.js") t = edit(t);
    files[f] = sha(t); if (f !== skip) writeFileSync(join(cdir, f), t);
  }
  writeFileSync(join(cdir, "version.json"), JSON.stringify({ api, version: "x", files }));
  if (breakHash) appendFileSync(join(cdir, "core.js"), "\n// changed after version.json\n");
}
const bumpVersion = v => s => s.replace(/CORE_VERSION = "[^"]+"/, `CORE_VERSION = "${v}"`);

test("loader: uses Parts Bin's copy when it is good, otherwise the built-in one", async t => {
  const builtinCount = await (async () => { const d = mkdtempSync(join(tmpdir(), "pb-ld-")); const c = startClient(d); try { await c.init(); return (await c.rpc("tools/list", {})).result.tools.length; } finally { c.close(); rmSync(d, { recursive: true, force: true }); } })();
  const cases = [
    ["no copy delivered", {}, "builtin", /hasn't delivered/],
    ["good copy, newer", { edit: bumpVersion("9.9.9") }, "app", null],
    ["good copy, same version", {}, "app", null],
    ["copy older than built-in", { edit: bumpVersion("1.0.0") }, "builtin", /newer than/],
    ["half-written / changed file", { edit: bumpVersion("9.9.9"), breakHash: true }, "builtin", /doesn't match/],
    ["missing file", { edit: bumpVersion("9.9.9"), skip: "views.js" }, "builtin", /views\.js is missing/],
    ["syntax error", { edit: s => bumpVersion("9.9.9")(s) + "\nthis is not javascript (\n" }, "builtin", /./],
    ["buildServer throws", { edit: s => bumpVersion("9.9.9")(s).replace("export function buildServer(deps) {", "export function buildServer(deps) { throw new Error('boom');") }, "builtin", /boom/],
    ["needs a newer loader (API 2)", { api: 2, edit: bumpVersion("9.9.9") }, "builtin", /API 2/],
  ];
  for (const [name, opt, want, reason] of cases) {
    await t.test(name, async () => {
      const dir = mkdtempSync(join(tmpdir(), "pb-ld-"));
      if (name !== "no copy delivered") appCopy(dir, opt);
      writeFileSync(join(dir, "inventory.json"), JSON.stringify(INV));
      const c = startClient(dir);
      try {
        await c.init();
        const tools = (await c.rpc("tools/list", {})).result.tools;
        assert.equal(tools.length, builtinCount, "all tools are there");
        const st = (await c.call("connector_status", {})).json;
        assert.equal(st.source.startsWith("Parts Bin"), want === "app", JSON.stringify(st));
        if (want === "app") assert.ok(!st.fallbackReason); else assert.match(st.fallbackReason || "", reason);
        if (opt.edit && want === "app" && name.includes("newer")) assert.equal(st.codeVersion, "9.9.9");
        const w = await c.call("where_is", { part: "C-0001" }); assert.equal(w.json[0].partId, "C-0001", "tools work");
      } finally { c.close(); rmSync(dir, { recursive: true, force: true }); }
    });
  }
});
