# Deploying playford.app

The site is static. Cloudflare serves `dist/` as a static-assets Worker, with no Worker script, on a route on the `playford.app` zone (`wrangler.jsonc`). The build writes `dist/_headers`, which holds the Content-Security-Policy and the caching rules. Nothing here changes DNS: the records below are set by hand in the Cloudflare dashboard.

## Deploying

- **From GitHub:** a push to `main` runs `.github/workflows/deploy.yml`. It builds, runs the accessibility audit under the real CSP, and then runs `wrangler deploy`. Pull requests are built and checked but not deployed.
- **By hand:** run `npm run deploy` after `npx wrangler login`. It does the same steps.

The workflow needs two repository secrets:

| Secret | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | A token from the "Edit Cloudflare Workers" template, limited to this account and the `playford.app` zone |
| `CLOUDFLARE_ACCOUNT_ID` | The account ID |

## playford.app

The zone must be on Cloudflare.

| Setting | Value |
|---|---|
| DNS | `AAAA` record for `@`, value `100::`, **proxied**. The address is a placeholder: the route on the proxied record sends every request to the Worker. |
| SSL/TLS, Edge Certificates | Always Use HTTPS: on. (`.app` is on the HSTS preload list, so browsers only use HTTPS anyway.) |

The optional `www.playford.app` needs an `AAAA www 100::` record, proxied, and a Redirect Rule: hostname equals `www.playford.app`, dynamic redirect to `concat("https://playford.app", http.request.uri.path)`, status 301, query string kept.

## The CSP

`integrations/security-headers.mjs` writes the policy at build time. It allows only the site's own files, plus these exceptions:

- **The inline theme script and the three inline font styles:** each is allowed by its SHA-256 hash. The hashes are computed from the built HTML, so they always match.
- **The WebAssembly engine:** allowed with `'wasm-unsafe-eval'`. The policy never allows `'unsafe-eval'` or `'unsafe-inline'`.
- **Cloudflare Web Analytics:** the zone has Web Analytics on with automatic setup, so Cloudflare adds its beacon to each page as it is served. The policy allows the script from `https://static.cloudflareinsights.com` and its reports to `https://cloudflareinsights.com`. The beacon is not in the built HTML, so the local audit never sees it.

The build fails if a page gains a `style` attribute or an inline event handler, because neither can be allowed by hash. `npm run test:a11y` serves `dist/` with the headers from `dist/_headers` and fails on any CSP violation.

## Redirects: playford.dev and playford.cloud

Both are temporary (302) redirects, because `.dev` will get its own docs later. Each zone must be on Cloudflare. In each zone:

1. **DNS:** add `AAAA` records for `@` and for `www`, both with value `100::` and both **proxied**. A Redirect Rule only runs on proxied traffic.
2. **SSL/TLS, Edge Certificates:** turn Always Use HTTPS on. (`.dev` is HSTS-preloaded like `.app`. `.cloud` is not.)
3. **Rules, Redirect Rules:** create a rule with these settings.

| Setting | playford.dev | playford.cloud |
|---|---|---|
| When incoming requests match | Custom filter expression: `(http.host eq "playford.dev") or (http.host eq "www.playford.dev")` | `(http.host eq "playford.cloud") or (http.host eq "www.playford.cloud")` |
| Type | Static | Static |
| URL | `https://github.com/TekGadgt/Playford` | `https://playford.app/` |
| Status code | 302 | 302 |
| Preserve query string | Off | Off |

To check them, `curl -sI https://playford.dev` and `curl -sI https://playford.cloud` should each answer `302` with the `location` above.
