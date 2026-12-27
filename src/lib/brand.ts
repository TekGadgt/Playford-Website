import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

// The brand kit lives at the repo root in playford-brand/ and is the single source of
// truth. Build-time endpoints read from it so nothing is copied into public/.
export const BRAND_DIR = join(process.cwd(), "playford-brand");

export function brandFile(...parts: string[]): Promise<Buffer> {
  return readFile(join(BRAND_DIR, ...parts));
}

export async function logoFiles(): Promise<string[]> {
  return (await readdir(join(BRAND_DIR, "logo"))).filter((f) => f.endsWith(".svg")).sort();
}

/** Serve a file from playford-brand/ as a static endpoint response. */
export async function serveBrandFile(type: string, ...parts: string[]): Promise<Response> {
  return new Response(new Uint8Array(await brandFile(...parts)), {
    headers: { "Content-Type": type },
  });
}
