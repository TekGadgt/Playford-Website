// @ts-check
import { defineConfig, fontProviders } from "astro/config";
import securityHeaders from "./integrations/security-headers.mjs";

// Fonts are the Latin-subset woff2 files from the @fontsource packages in node_modules,
// so the build never fetches from a CDN and the site serves its own font files.
/** @param {string} pkg @param {number} weight @param {"normal" | "italic"} style */
const variant = (pkg, weight, style) => ({
  weight,
  style,
  src: /** @type {[string]} */ ([`@fontsource/${pkg}/files/${pkg}-latin-${weight}-${style}.woff2`]),
});

export default defineConfig({
  site: "https://playford.app",
  output: "static",
  trailingSlash: "ignore",
  build: { format: "directory" },
  // Writes dist/_headers with a hash-based Content-Security-Policy for Cloudflare.
  integrations: [securityHeaders()],
  // Ship every asset as a file (no data: URIs), so a later Content-Security-Policy stays simple.
  vite: { build: { assetsInlineLimit: 0 } },
  fonts: [
    {
      provider: fontProviders.local(),
      name: "IM Fell English",
      cssVariable: "--font-heading",
      fallbacks: ["Georgia", "serif"],
      options: { variants: [variant("im-fell-english", 400, "normal")] },
    },
    {
      provider: fontProviders.local(),
      name: "Atkinson Hyperlegible",
      cssVariable: "--font-body",
      fallbacks: ["system-ui", "sans-serif"],
      options: {
        variants: [
          variant("atkinson-hyperlegible", 400, "normal"),
          variant("atkinson-hyperlegible", 400, "italic"),
          variant("atkinson-hyperlegible", 700, "normal"),
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Atkinson Hyperlegible Mono",
      cssVariable: "--font-mono",
      fallbacks: ["ui-monospace", "monospace"],
      options: { variants: [variant("atkinson-hyperlegible-mono", 400, "normal")] },
    },
  ],
});
