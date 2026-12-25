/* Unit tests for web/js/29-match.js (shared by the app and the Claude connector).
   Run: npm run test:match   (uses Node's built-in test runner, no dependencies) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const M = require("../web/js/29-match.js");

test("values normalise across notations", () => {
  const same = (a, b) => assert.equal(M.normValue(a), M.normValue(b), `${a} vs ${b}`);
  same("4k7", "4.7k"); same("4.7kΩ", "4700R"); same("4K7", "4700ohm"); same("10k", "10000Ω");
  same("100nF", "0.1uF"); same("100n", "100nF"); same("2n2", "2.2nF"); same("4u7", "4.7µF");
  same("1M", "1000k"); same("10uH", "10µH"); same("0R", "0Ω");
  assert.notEqual(M.normValue("100nF"), M.normValue("100nH"));
  assert.equal(M.normValue("100"), "");
  assert.equal(M.normValue("STM32F103"), "");
});
test("values come out of free-text names", () => {
  assert.equal(M.valueFromText("10k resistor 0603"), M.normValue("10k"));
  assert.equal(M.valueFromText("Cap 100nF 50V X7R"), M.normValue("100nF"));
  assert.equal(M.valueFromText("100 nF ceramic"), M.normValue("100nF"));
});
test("packages normalise", () => {
  for (const p of ["0603", "C0603", "R_0603_1608Metric", "LED_0603"]) assert.equal(M.normPackage(p), "0603", p);
  assert.equal(M.normPackage("SOT-23-3"), "SOT-23"); assert.equal(M.normPackage("SOT23"), "SOT-23");
  assert.equal(M.normPackage("SOT-23-5"), "SOT-23-5");
  assert.equal(M.normPackage("SOIC-8"), M.normPackage("SOP-8"));
  assert.equal(M.packageFromText("10k resistor 0603 1%"), "0603");
});
const items = [
  { partId: "C-0001", name: "10k resistor 0603", qty: 500, lcsc: "C25804" },
  { partId: "C-0002", name: "Cap", value: "100nF", package: "C0402", qty: 40 },
  { partId: "C-0003", name: "AMS1117-3.3 LDO", mpn: "AMS1117-3.3", package: "SOT-223", qty: 2 },
  { partId: "C-0004", name: "Red LED", qty: 12 },
];
test("match order: original id > mpn > value+package > name", () => {
  assert.equal(M.findMatch({ lcsc: "c25804" }, items).method, "original_id");
  assert.equal(M.findMatch({ mpn: "ams1117 3.3" }, items).item.partId, "C-0003");
  const vp = M.findMatch({ value: "0.1uF", package: "0402" }, items);
  assert.equal(vp.method, "value_package"); assert.equal(vp.item.partId, "C-0002");
  const byName = M.findMatch({ value: "4.7k", package: "0603" }, items); // no 4k7 in stock
  assert.equal(byName.method, "none");
  assert.equal(M.findMatch({ comment: "10K", footprint: "R0603" }, items).item.partId, "C-0001"); // value from item name
  assert.equal(M.findMatch({ name: "red led" }, items).method, "name");
});
test("check_bom statuses", () => {
  const r = M.checkBom([
    { designator: "R1,R2", value: "10k", package: "0603", qty: 2 },
    { designator: "U1", mpn: "AMS1117-3.3", qty: 3 },
    { designator: "C9", value: "22uF", package: "0805", qty: 1 },
  ], items);
  assert.deepEqual(r.map(x => x.status), ["have", "short", "missing"]);
  assert.equal(r[1].shortBy, 1); assert.equal(r[1].method, "mpn"); assert.equal(r[2].shortBy, 1);
  assert.equal(M.checkBom([{ mpn: "AMS1117-3.3", qty: 1 }], items, { boards: 5 })[0].shortBy, 3);
});
test("export rows (originalId) match too", () => {
  assert.equal(M.findMatch({ lcsc: "C25804" }, [{ partId: "X", originalId: "C25804", name: "x", qty: 1 }]).item.partId, "X");
});
test("blank BOM rows are skipped; name-only matches carry a note", () => {
  const r = M.checkBom([{ value: "10k", package: "0603", qty: 1 }, { designator: "", qty: 1 }, { name: "Red LED", qty: 1 }], items);
  assert.equal(r.length, 2); assert.equal(r[1].method, "name"); assert.match(r[1].note, /name only/); assert.equal(r[0].line, 1); assert.equal(r[1].line, 3);
});
