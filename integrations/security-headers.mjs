// Writes dist/_headers after the build: a Content-Security-Policy with the SHA-256 of
// every inline <script> and <style> in the built pages, plus the other security and
// caching headers. Cloudflare serves the file's headers with the static assets.
//
// The CSP allows WebAssembly with 'wasm-unsafe-eval' and never allows 'unsafe-eval'
// or 'unsafe-inline'. Cloudflare Web Analytics, which the zone injects into each page,
// may load its beacon and send its reports. The build fails on anything a hash cannot cover: style
// attributes and inline event handlers.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const sha256 = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;

async function htmlFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await htmlFiles(path)));
    else if (entry.name.endsWith(".html")) out.push(path);
  }
  return out;
}

/** The policy for the given inline script and style hashes. */
export function contentSecurityPolicy(scriptHashes, styleHashes) {
  return [
    "default-src 'none'",
    ["script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com", ...scriptHashes].join(" "),
    ["style-src 'self'", ...styleHashes].join(" "),
    "img-src 'self'",
    "font-src 'self'",
    // The engine's .wasm file is fetched; the analytics beacon reports to Cloudflare.
    "connect-src 'self' https://cloudflareinsights.com",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export default function securityHeaders() {
  return {
    name: "playford:security-headers",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const scripts = new Set();
        const styles = new Set();
        const problems = [];
        for (const file of await htmlFiles(root)) {
          const html = await readFile(file, "utf8");
          for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
            const [, attrs, body] = m;
            if (/\bsrc=/.test(attrs)) continue;
            // Data blocks are never run, so a CSP does not apply to them.
            if (/\btype="application\/(?:ld\+)?json"/.test(attrs)) continue;
            scripts.add(sha256(body));
          }
          for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) styles.add(sha256(m[1]));
          if (/<[^>]+\sstyle=/.test(html)) problems.push(`${file}: a style attribute (use a class)`);
          if (/<[^>]+\son[a-z]+=/i.test(html)) problems.push(`${file}: an inline event handler`);
        }
        if (problems.length) throw new Error(`CSP: these cannot be allowed by hash:\n  ${problems.join("\n  ")}`);

        const csp = contentSecurityPolicy([...scripts].sort(), [...styles].sort());
        const headers = `# Written by integrations/security-headers.mjs at build time. Do not edit.
/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains

/_astro/*
  Cache-Control: public, max-age=31536000, immutable
`;
        await writeFile(join(root, "_headers"), headers);
        logger.info(`_headers written: ${scripts.size} inline script(s), ${styles.size} inline style(s) hashed`);
      },
    },
  };
}
