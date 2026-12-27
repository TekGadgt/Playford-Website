import { zipSync, type Zippable } from "fflate";
import { brandFile, logoFiles } from "./brand";

// Fixed timestamp so the zip is byte-identical between builds.
const MTIME = new Date("2026-12-26T00:00:00Z");

let cached: Promise<{ bytes: Uint8Array; svgCount: number }> | undefined;

/** The logo download: every SVG in playford-brand/logo plus BRAND.md. */
export function logoZip() {
  cached ??= (async () => {
    const files = await logoFiles();
    const tree: Zippable = {};
    for (const name of files) {
      tree[`playford-logo/logo/${name}`] = [new Uint8Array(await brandFile("logo", name)), { mtime: MTIME }];
    }
    tree["playford-logo/BRAND.md"] = [new Uint8Array(await brandFile("BRAND.md")), { mtime: MTIME }];
    return { bytes: zipSync(tree, { level: 9 }), svgCount: files.length };
  })();
  return cached;
}
