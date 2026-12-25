/* Copy the app's part matcher (web/js/29-match.js) into the connector so both
   use exactly the same matching. Run before test/pack; never edit the copy. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const here = fileURLToPath(new URL(".", import.meta.url));
const src = join(here, "..", "..", "web", "js", "29-match.js");
const dst = join(here, "..", "server", "shared", "match.cjs");
mkdirSync(join(here, "..", "server", "shared"), { recursive: true });
writeFileSync(dst, "/* GENERATED from web/js/29-match.js by scripts/sync-shared.mjs — do not edit here. */\n" + readFileSync(src, "utf8"));
console.log("synced", dst);
