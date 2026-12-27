// Copies a built playford-wasm package into src/vendor/playford-wasm/:
//
//   npm run wasm:copy -- ~/projects/Playford/crates/playford-wasm/pkg
//
// Build it first with crates/playford-wasm/build.sh in the Playford repo. Refuses a
// package built from a working tree with uncommitted changes (SOURCE_COMMIT ending in
// -dirty), so the commit recorded here always names the code that is running.
// Then run `npm run check:examples` with a `playford` CLI built from the same commit.
import { copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const FILES = ["playford_wasm.js", "playford_wasm.d.ts", "playford_wasm_bg.wasm", "playford_wasm_bg.wasm.d.ts", "package.json", "SOURCE_COMMIT"];
const from = process.argv[2];
if (!from) {
  console.error("usage: npm run wasm:copy -- PATH/TO/playford-wasm/pkg");
  process.exit(2);
}
const commit = readFileSync(join(from, "SOURCE_COMMIT"), "utf8").trim();
if (!/^[0-9a-f]{40}$/.test(commit)) {
  console.error(`SOURCE_COMMIT is "${commit}": build from a clean checkout of a commit.`);
  process.exit(1);
}
const to = new URL("../src/vendor/playford-wasm/", import.meta.url);
for (const f of FILES) copyFileSync(join(from, f), new URL(f, to));
console.log(`Copied playford-wasm from commit ${commit}.`);
