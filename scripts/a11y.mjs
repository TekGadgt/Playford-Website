// Accessibility checks against the built site in dist/ (run `npm run build` first).
//
//   node scripts/a11y.mjs [--shots DIR]
//
// Runs axe (WCAG 2.2 A/AA plus best practices) in light, dark and forced-colors modes,
// then checks what axe does not: headings, landmarks, the skip link, focus order and
// visible focus, underlined links, keyboard access to scrolling regions, and overflow
// at 320px, at 200% text size and with WCAG text-spacing overrides. Exits 1 on any failure.

import { createServer } from "node:http";
import { readFile, stat, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";

const DIST = join(process.cwd(), "dist");
const shotsArg = process.argv.indexOf("--shots");
const SHOTS = shotsArg > 0 ? process.argv[shotsArg + 1] : undefined;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".zip": "application/zip",
  ".wasm": "application/wasm",
};

// The headers Cloudflare will send, from dist/_headers (written by the build), so every
// check runs under the real Content-Security-Policy.
const HEADER_RULES = [];
for (const line of (await readFile(join(DIST, "_headers"), "utf8")).split("\n")) {
  if (!line.trim() || line.startsWith("#")) continue;
  if (!/^\s/.test(line)) HEADER_RULES.push({ prefix: line.trim().replace(/\*$/, ""), headers: {} });
  else {
    const [name, ...value] = line.trim().split(":");
    HEADER_RULES.at(-1).headers[name] = value.join(":").trim();
  }
}
const headersFor = (path) => Object.assign({}, ...HEADER_RULES.filter((r) => path.startsWith(r.prefix)).map((r) => r.headers));
if (!headersFor("/")["Content-Security-Policy"]) throw new Error("dist/_headers has no Content-Security-Policy");

const server = createServer(async (req, res) => {
  try {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    let file = join(DIST, path);
    if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, "index.html");
    const body = await readFile(file);
    res.writeHead(200, { ...headersFor(path), "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const failures = [];
const fail = (where, msg) => failures.push(`[${where}] ${msg}`);

const browser = await chromium.launch();

/** Fails on any Content-Security-Policy violation the page reports. */
function watchCsp(page) {
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text())) fail("CSP", msg.text());
  });
}
if (SHOTS) await mkdir(SHOTS, { recursive: true });

// userStyles: the check adds a stylesheet standing in for the reader's own (text size,
// text spacing). A CSP does not apply to user stylesheets, so those pages bypass it.
async function openPage({ width = 1280, height = 900, colorScheme = "light", forcedColors = "none", reducedMotion = "no-preference", userStyles = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, forcedColors, reducedMotion, bypassCSP: userStyles });
  const page = await context.newPage();
  watchCsp(page);
  const external = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(BASE)) external.push(r.url());
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  return { page, context, external };
}

async function shot(page, name) {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

/** Elements whose right edge passes the viewport, and whether the page scrolls sideways. */
async function overflow(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const pageScrolls = document.documentElement.scrollWidth > vw;
    const offenders = [];
    for (const el of document.querySelectorAll("body *")) {
      // Content inside a scroll container that can be reached by keyboard is fine.
      if (el.closest("pre[tabindex]")) continue;
      const r = el.getBoundingClientRect();
      const name = `${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).split(" ")[0] : ""}`;
      if (el.closest(".visually-hidden, .skip-link")) continue;
      if (r.width && r.right > vw + 1) offenders.push(`${name}: right ${Math.round(r.right)} > ${vw}`);
      if (r.width && r.left < -1) offenders.push(`${name}: left ${Math.round(r.left)} < 0`);
    }
    return { pageScrolls, offenders: offenders.slice(0, 10) };
  });
}

// 1. axe in each colour mode.
for (const mode of [
  { name: "light", colorScheme: "light" },
  { name: "dark", colorScheme: "dark" },
  { name: "forced-colors", colorScheme: "dark", forcedColors: "active" },
]) {
  const { page, context, external } = await openPage(mode);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa", "best-practice"])
    .analyze();
  for (const v of results.violations) {
    fail(`axe ${mode.name}`, `${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).join("\n    ")}`);
  }
  console.log(`axe ${mode.name}: ${results.violations.length} violations, ${results.passes.length} rules passed, ${results.incomplete.length} need review`);
  for (const i of results.incomplete) console.log(`  needs review: ${i.id} (${i.nodes.length}): ${i.help}`);
  if (external.length) fail(mode.name, `third-party requests: ${external.join(", ")}`);
  await shot(page, mode.name);
  await context.close();
}

// 2. Structure, links, focus.
{
  const { page, context } = await openPage();
  const s = await page.evaluate(() => {
    const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => ({ level: +h.tagName[1], text: h.textContent.trim() }));
    const links = [...document.querySelectorAll("a[href]")].map((a) => ({
      text: a.textContent.replace(/\s+/g, " ").trim(),
      name: a.getAttribute("aria-label") ?? a.textContent.replace(/\s+/g, " ").trim(),
      href: a.getAttribute("href"),
      underlined: getComputedStyle(a).textDecorationLine.includes("underline"),
    }));
    const imgs = [...document.querySelectorAll("img")].map((i) => ({ src: i.getAttribute("src"), alt: i.getAttribute("alt") }));
    const landmarks = {
      banner: document.querySelectorAll("body > header").length,
      main: document.querySelectorAll("main").length,
      contentinfo: document.querySelectorAll("body > footer").length,
    };
    const scrollers = [...document.querySelectorAll("body *")]
      .filter((el) => {
        const cs = getComputedStyle(el);
        return /(auto|scroll)/.test(cs.overflowX + cs.overflowY) && (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
      })
      .map((el) => ({ tag: el.tagName.toLowerCase(), focusable: el.tabIndex >= 0, name: el.getAttribute("aria-label") ?? el.getAttribute("aria-labelledby") }));
    return { headings, links, imgs, landmarks, scrollers, lang: document.documentElement.lang };
  });

  const h1s = s.headings.filter((h) => h.level === 1);
  if (h1s.length !== 1) fail("headings", `expected one h1, found ${h1s.length}`);
  s.headings.forEach((h, i) => {
    if (i && h.level > s.headings[i - 1].level + 1) fail("headings", `"${h.text}" (h${h.level}) skips a level after h${s.headings[i - 1].level}`);
  });
  for (const [k, n] of Object.entries(s.landmarks)) if (n !== 1) fail("landmarks", `expected one ${k}, found ${n}`);
  for (const l of s.links) {
    if (!l.underlined && !l.href.startsWith("#")) fail("links", `not underlined: "${l.text}"`);
    if (/^(here|click here|more|read more|link|download)$/i.test(l.name)) fail("links", `vague link text: "${l.name}"`);
  }
  // The same link text must always go to the same place.
  const byText = new Map();
  for (const l of s.links) {
    if (byText.has(l.name) && byText.get(l.name) !== l.href) fail("links", `"${l.name}" goes to two places`);
    byText.set(l.name, l.href);
  }
  for (const i of s.imgs) if (i.alt === null) fail("images", `no alt: ${i.src}`);
  if (!s.lang) fail("lang", "no lang on <html>");

  console.log("\nHeadings:\n" + s.headings.map((h) => `${"  ".repeat(h.level - 1)}h${h.level} ${h.text}`).join("\n"));
  console.log("\nLinks:\n" + s.links.map((l) => `  "${l.name}" -> ${l.href}`).join("\n"));
  console.log("\nImages:\n" + s.imgs.map((i) => `  ${i.src.split("/").pop()}: alt="${i.alt}"`).join("\n"));
  console.log("\nScrolling regions at 1280px:", s.scrollers.length ? s.scrollers : "none");

  // Tab through the page: the skip link comes first and works, every stop has a visible
  // focus indicator, and every scrolling region is a stop.
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => ({ text: document.activeElement.textContent.trim(), href: document.activeElement.getAttribute("href"), visible: document.activeElement.getBoundingClientRect().top >= 0 }));
  if (first.href !== "#main") fail("skip link", `first Tab stop is "${first.text}", not the skip link`);
  if (!first.visible) fail("skip link", "skip link is off screen when focused");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  const afterSkip = await page.evaluate(() => !!document.activeElement.closest("main"));
  if (!afterSkip) fail("skip link", "Tab after the skip link does not land inside main");

  await page.evaluate(() => document.activeElement.blur());
  await page.goto(BASE);
  const stops = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.getAttribute("aria-label") ?? (el.labels?.[0]?.textContent ? `${el.type} ${el.labels[0].textContent}` : el.textContent)).replace(/\s+/g, " ").trim().slice(0, 50),
        outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2,
      };
    });
    if (!info || stops.some((s) => s.tag === info.tag && s.text === info.text && s === stops[0])) break;
    stops.push(info);
  }
  console.log("\nTab order:\n" + stops.map((s, i) => `  ${i + 1}. <${s.tag}> ${s.text}${s.outline ? "" : "  ** no visible focus **"}`).join("\n"));
  for (const st of stops) if (!st.outline) fail("focus", `no visible focus on <${st.tag}> "${st.text}"`);
  await context.close();
}

// 2b. Links, code and other inline text run into the words around them when the HTML loses a space (Astro's
//     compression drops a line break between text and a tag), as in "crates.io:playford-core".
{
  const { page, context } = await openPage();
  const glued = await page.evaluate(() => {
    // Text nodes in order, and each <br> as a line break between them.
    /** @type {Node[]} */
    const texts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE || n.nodeName === "BR") texts.push(n);
    }
    const textOf = (/** @type {Node} */ n) => (n.nodeName === "BR" ? "\n" : (n.textContent ?? ""));
    const out = [];
    for (const a of document.querySelectorAll("a, code, strong, em, cite, kbd")) {
      if (a.closest("pre")) continue;
      // Only the words of the same paragraph or list item are its neighbours.
      const block = a.closest("p, li, h1, h2, h3, h4, figcaption, td, th, dt, dd");
      if (!block) continue;
      const own = texts.filter((t) => block.contains(t));
      const first = own.findIndex((t) => a.contains(t));
      if (first < 0) continue;
      let last = first;
      while (last + 1 < own.length && a.contains(own[last + 1])) last++;
      const before = own.slice(0, first).map(textOf).join("").slice(-1);
      const after = (own[last + 1] ? textOf(own[last + 1]) : "").slice(0, 1);
      const text = a.textContent ?? "";
      if (/[\p{L}\p{N},:;]/u.test(before) && /^[\p{L}\p{N}]/u.test(text)) out.push(`"…${before}${text}"`);
      if (/[\p{L}\p{N}]$/u.test(text) && /[\p{L}\p{N}(]/u.test(after)) out.push(`"${text}${after}…"`);
    }
    return out;
  });
  for (const g of glued) fail("spacing", `inline text runs into the text next to it: ${g}`);
  console.log(`\nInline spacing: ${glued.length} glued`);
  await context.close();
}

// 3. Reflow at 320px, in both themes.
for (const colorScheme of ["light", "dark"]) {
  const { page, context } = await openPage({ width: 320, height: 640, colorScheme });
  const o = await overflow(page);
  if (o.pageScrolls) fail(`320px ${colorScheme}`, "page scrolls sideways");
  for (const x of o.offenders) fail(`320px ${colorScheme}`, x);
  const scrollers = await page.evaluate(() =>
    [...document.querySelectorAll("pre")].filter((p) => p.scrollWidth > p.clientWidth).map((p) => ({ focusable: p.tabIndex >= 0, label: p.getAttribute("aria-label") ?? p.getAttribute("aria-labelledby") })),
  );
  for (const s of scrollers) if (!s.focusable || !s.label) fail(`320px ${colorScheme}`, "a scrolling code block cannot be reached by keyboard or has no name");
  console.log(`\n320px ${colorScheme}: ${scrollers.length} code blocks scroll, all focusable: ${scrollers.every((s) => s.focusable)}`);
  await shot(page, `320-${colorScheme}`);
  await context.close();
}

// 4. 200% text size (the browser's default font size doubled, as a user setting would),
//    at a 640px viewport (1280px at 200% zoom) and at 1280px.
for (const width of [640, 1280]) {
  const { page, context } = await openPage({ width, height: 900, userStyles: true });
  await page.addStyleTag({ content: "html { font-size: 225% !important; }" }); // 2 x the site's 112.5%
  const o = await overflow(page);
  if (o.pageScrolls) fail(`200% text @${width}`, "page scrolls sideways");
  for (const x of o.offenders) fail(`200% text @${width}`, x);
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll("p, li, h1, h2, h3, h4, figcaption, a, code")]
      .filter((el) => el.scrollHeight > el.clientHeight + 2 && getComputedStyle(el).overflowY === "hidden")
      .map((el) => el.textContent.slice(0, 40)),
  );
  for (const c of clipped) fail(`200% text @${width}`, `clipped: ${c}`);
  await shot(page, `text200-${width}`);
  await context.close();
}

// 5. WCAG 1.4.12 text spacing.
{
  const { page, context } = await openPage({ width: 1280, userStyles: true });
  await page.addStyleTag({
    content: "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }",
  });
  const o = await overflow(page);
  if (o.pageScrolls) fail("text spacing", "page scrolls sideways");
  for (const x of o.offenders) fail("text spacing", x);
  await shot(page, "text-spacing");
  await context.close();
}

// 6. Reduced motion: there should be no motion at all to reduce.
{
  const { page, context } = await openPage({ reducedMotion: "no-preference" });
  const moving = await page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter((el) => {
        const cs = getComputedStyle(el);
        return cs.animationName !== "none" || parseFloat(cs.transitionDuration) > 0;
      })
      .map((el) => el.tagName.toLowerCase()),
  );
  const smooth = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
  if (moving.length) fail("motion", `animated or transitioned elements: ${moving.join(", ")}`);
  if (smooth === "smooth") fail("motion", "smooth scrolling is on");
  console.log(`\nMotion: ${moving.length} animated elements, scroll-behavior ${smooth}`);
  await context.close();
}

// 7. Forced colors: the fixed brand panels and swatches must keep their colours, and
//    the logo must still be visible.
{
  const { page, context } = await openPage({ colorScheme: "dark", forcedColors: "active" });
  const kept = await page.evaluate(() =>
    [...document.querySelectorAll(".panel, .chip span")].map((el) => ({ cls: el.className.split(" ")[0], bg: getComputedStyle(el).backgroundColor, adjust: getComputedStyle(el).forcedColorAdjust })),
  );
  for (const k of kept) if (k.adjust !== "none") fail("forced colors", `.${k.cls} loses its brand colour (forced-color-adjust: ${k.adjust})`);
  await shot(page, "forced-colors-full");
  await context.close();
}

// 7b. Engraved score: hidden from assistive technology, linked to the description,
//     and black on white with a border whatever the theme.
for (const colorScheme of ["light", "dark"]) {
  const { page, context } = await openPage({ colorScheme });
  const e = await page.evaluate(() => {
    const fig = document.querySelector(".view-engraved");
    const img = fig?.querySelector("img");
    const score = fig?.querySelector(".score");
    const desc = document.getElementById(fig?.getAttribute("aria-describedby") ?? "");
    const cs = score && getComputedStyle(score);
    return {
      found: !!img,
      alt: img?.getAttribute("alt"),
      describedBy: !!desc && desc.textContent.includes("Bar 1"),
      bg: cs?.backgroundColor,
      border: cs ? `${cs.borderTopStyle} ${cs.borderTopColor}` : null,
      loaded: !!img && img.complete && img.naturalWidth > 0,
    };
  });
  if (!e.found) fail(`engraved ${colorScheme}`, "no engraved score");
  else {
    if (e.alt !== "") fail(`engraved ${colorScheme}`, `image is not hidden from assistive technology (alt=${JSON.stringify(e.alt)})`);
    if (!e.describedBy) fail(`engraved ${colorScheme}`, "figure is not linked to the text description");
    if (e.bg !== "rgb(255, 255, 255)") fail(`engraved ${colorScheme}`, `score background is ${e.bg}, not white`);
    if (!e.border?.startsWith("solid")) fail(`engraved ${colorScheme}`, `no visible border (${e.border})`);
    if (!e.loaded) fail(`engraved ${colorScheme}`, "SVG did not load");
  }
  await context.close();
}

// 8. Theme switch: native radios, applies and remembers the choice, can go back to
//    the system setting, has no axe violations in an overridden theme, and is
//    hidden when JavaScript is off.
{
  const bgOf = (page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const IVORY = "rgb(243, 238, 226)";
  const INK = "rgb(41, 35, 50)";

  // System says light; pick Dark by keyboard.
  const { page, context } = await openPage({ colorScheme: "light" });
  if (await page.locator(".theme-switch").isHidden()) fail("theme switch", "hidden with JavaScript on");
  const system = page.getByRole("radio", { name: "System" });
  if (!(await system.isChecked())) fail("theme switch", "System is not selected by default");
  await system.focus();
  await page.keyboard.press("ArrowRight"); // Light
  await page.keyboard.press("ArrowRight"); // Dark
  if (!(await page.getByRole("radio", { name: "Dark" }).isChecked())) fail("theme switch", "arrow keys do not move the selection");
  if ((await bgOf(page)) !== INK) fail("theme switch", `Dark on a light system: background is ${await bgOf(page)}`);
  if (!(await page.locator("header .for-dark").isVisible()) || (await page.locator("header .for-light").isVisible())) {
    fail("theme switch", "header logo does not follow the chosen theme");
  }
  const forced = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  for (const v of forced.violations) fail("axe Dark chosen on light system", `${v.id}: ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).join("\n    ")}`);
  await shot(page, "theme-dark-chosen");

  // The choice survives a reload, with no flash: the attribute is set before scripts load.
  await page.reload({ waitUntil: "domcontentloaded" });
  const early = await page.evaluate(() => document.documentElement.dataset.theme);
  if (early !== "dark") fail("theme switch", `stored choice not applied before load (data-theme=${early})`);
  await page.waitForLoadState("networkidle");
  if (!(await page.getByRole("radio", { name: "Dark" }).isChecked())) fail("theme switch", "stored choice not shown in the switch");
  const meta = await page.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content));
  if (meta.some((c) => c !== "#292332")) fail("theme switch", `theme-color not updated: ${meta.join(", ")}`);

  // Back to System.
  await page.getByRole("radio", { name: "System" }).click();
  const after = await page.evaluate(() => ({ attr: document.documentElement.dataset.theme ?? null, stored: localStorage.getItem("playford-theme") }));
  if (after.attr || after.stored) fail("theme switch", `System leaves data-theme=${after.attr}, stored=${after.stored}`);
  if ((await bgOf(page)) !== IVORY) fail("theme switch", "System on a light system is not light");
  await context.close();

  // System says dark; pick Light.
  {
    const { page, context } = await openPage({ colorScheme: "dark" });
    await page.getByRole("radio", { name: "Light" }).click();
    if ((await bgOf(page)) !== IVORY) fail("theme switch", "Light on a dark system is not light");
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    for (const v of r.violations) fail("axe Light chosen on dark system", `${v.id}: ${v.help}`);
    await shot(page, "theme-light-chosen");
    await context.close();
  }

  // JavaScript off: no switch, system theme still works.
  {
    const ctx = await browser.newContext({ javaScriptEnabled: false, colorScheme: "dark" });
    const p = await ctx.newPage();
    await p.goto(BASE);
    if (await p.locator(".theme-switch").isVisible()) fail("theme switch", "visible with JavaScript off");
    if ((await bgOf(p)) !== INK) fail("theme switch", "system dark theme broken with JavaScript off");
    await ctx.close();
  }
  console.log("\nTheme switch: checked");
}

// 9. Try it: the engine loads only when a button is first pressed, results appear under
//    their command and are announced, PTF errors name the line and are tied to the text
//    area, Tab leaves the text area, nothing goes to another host, and the section
//    still makes sense with JavaScript off or when the engine cannot load.
try {
  const where = "try it";
  const sectionAxe = async (page, label) => {
    const r = await new AxeBuilder({ page })
      .include("[data-try]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa", "best-practice"])
      .analyze();
    for (const v of r.violations) fail(`axe ${label}`, `${v.id}: ${v.help}\n    ${v.nodes.map((n) => n.target.join(" ")).join("\n    ")}`);
  };
  const lastResult = (page) => page.locator("[data-try-output] .entry").last();
  const status = (page) => page.locator("[data-try-status]");
  const waitForEntries = (page, n) =>
    page.waitForFunction((n) => document.querySelectorAll("[data-try-output] .entry").length >= n, n, { timeout: 15000 });
  const press = async (page, name) => {
    // Keyboard only: focus the button and press Enter.
    await page.getByRole("button", { name, exact: true }).focus();
    await page.keyboard.press("Enter");
  };

  for (const colorScheme of ["light", "dark"]) {
    const { page, context, external } = await openPage({ colorScheme });
    const wasmRequests = [];
    page.on("request", (r) => {
      if (r.url().endsWith(".wasm")) wasmRequests.push(r.url());
    });
    if (await page.locator("[data-try-nojs]").isVisible()) fail(where, "the no-JavaScript note shows with JavaScript on");
    if (await page.locator("#try-ptf").evaluate((/** @type {HTMLTextAreaElement} */ t) => t.readOnly)) fail(where, "the text area is still read-only");
    await page.waitForTimeout(300);
    if (wasmRequests.length) fail(where, "the engine loaded before anything was pressed");
    await sectionAxe(page, `try it, ${colorScheme}, before use`);

    // Tab leaves the text area.
    await page.locator("#try-ptf").focus();
    await page.keyboard.press("Tab");
    if (await page.evaluate(() => document.activeElement?.id === "try-ptf")) fail(where, "Tab does not leave the text area");

    // Describe: the real engine's output, under its command, announced as a summary.
    await press(page, "Describe");
    await waitForEntries(page, 1);
    if (!wasmRequests.length) fail(where, "no .wasm request after the first press");
    const cmd = await lastResult(page).locator(".cmd").innerText();
    if (cmd !== "$ playford describe starter.ptf --full") fail(where, `Describe shows "${cmd}"`);
    const described = await lastResult(page).locator("pre").innerText();
    if (!described.startsWith("Try me. 1 part: Piano, 2 staves.") || !described.includes("\nBar 4.")) fail(where, `unexpected Describe output: ${described}`);
    await page.waitForTimeout(150);
    const said = await status(page).innerText();
    if (!/^Describe: 5 lines in the output\. It starts: Try me\./.test(said)) fail(where, `Describe announced "${said}"`);

    // Voice writes the result back; Undo takes it out again.
    await press(page, "Voice the chords");
    await waitForEntries(page, 2);
    const voiced = await page.locator("#try-ptf").inputValue();
    if (!voiced.includes("<C4 E4 G4>:2")) fail(where, "voicing did not reach the text area");
    if ((await lastResult(page).locator(".cmd").innerText()) !== "$ playford voice starter.ptf --part Piano") fail(where, "wrong voice command");

    // Moves are announced in full, word for word as shown.
    await press(page, "Next bar");
    await waitForEntries(page, 3);
    await page.waitForTimeout(150);
    const moved = await lastResult(page).locator("pre").innerText();
    if ((await status(page).innerText()) !== moved) fail(where, `move announced "${await status(page).innerText()}", shown "${moved}"`);
    if (!moved.includes("bar 2")) fail(where, `Next bar says "${moved}"`);
    if ((await page.evaluate(() => document.activeElement?.textContent)) !== "Next bar") fail(where, "focus left the button that was pressed");

    await press(page, "Undo");
    await waitForEntries(page, 4);
    if (!(await page.locator("#try-ptf").inputValue()).includes("piano.1 1-4: | R | R | R | R |")) fail(where, "Undo did not restore the text");
    await press(page, "Redo");
    await press(page, "Undo");
    await press(page, "Undo");
    await waitForEntries(page, 7);
    const nothing = await lastResult(page).innerText();
    if (!nothing.includes("Problem:") || !nothing.includes("there is nothing to undo")) fail(where, `second Undo shows "${nothing}"`);

    // Downloads are files made in the page.
    const [download] = await Promise.all([page.waitForEvent("download"), press(page, "Download MIDI")]);
    if (download.suggestedFilename() !== "starter.mid") fail(where, `MIDI download is called ${download.suggestedFilename()}`);
    const bytes = await (await import("node:fs/promises")).readFile(await download.path());
    if (bytes.subarray(0, 4).toString() !== "MThd") fail(where, "the MIDI download is not a MIDI file");

    // An example with a mistake: the error names the line, is tied to the text area, and
    // "Go to line" puts the cursor on it.
    await press(page, "Two mistakes");
    await press(page, "Analyze");
    await page.waitForFunction(() => document.querySelector("#try-ptf")?.getAttribute("aria-invalid") === "true", null, { timeout: 5000 });
    const described_by = await page.locator("#try-ptf").getAttribute("aria-describedby");
    if (!described_by?.split(" ").includes("try-ptf-errors")) fail(where, "errors are not in the text area's description");
    const errText = await page.locator("#try-ptf-errors").innerText();
    if (!errText.includes("Line 7, column 30, bar 1")) fail(where, `the error does not name its place: ${errText}`);
    await page.waitForTimeout(150);
    if (!(await status(page).innerText()).includes("line 7")) fail(where, `error announced as "${await status(page).innerText()}"`);
    await press(page, "Go to line 7");
    const sel = await page.locator("#try-ptf").evaluate((/** @type {HTMLTextAreaElement} */ t) => ({ focused: document.activeElement === t, text: t.value.slice(t.selectionStart, t.selectionEnd) }));
    if (!sel.focused || sel.text !== "H5:4") fail(where, `Go to line 7 selects "${sel.text}", focused ${sel.focused}`);
    await sectionAxe(page, `try it, ${colorScheme}, after use`);
    await shot(page, `try-it-${colorScheme}`);

    // Fixing the mistake clears the error.
    await page.locator("#try-ptf").fill((await page.locator("#try-ptf").inputValue()).replace("H5:4", "B4:4"));
    await press(page, "Analyze");
    await page.waitForFunction(() => !document.querySelector("#try-ptf")?.hasAttribute("aria-invalid"), null, { timeout: 5000 }).catch(() => {});
    const second = await page.locator("#try-ptf-errors").innerText();
    if (!second.includes("Line 8")) fail(where, `after the first fix, the next error is not shown: ${second}`);

    if (external.length) fail(where, `requests to other hosts: ${external.join(", ")}`);
    await context.close();
  }

  // 320px wide after use: nothing sticks out.
  {
    const { page, context } = await openPage({ width: 320, height: 800 });
    await press(page, "Analyze");
    await waitForEntries(page, 1);
    const o = await overflow(page);
    if (o.pageScrolls || o.offenders.length) fail(`${where} 320px`, o.offenders.join("; ") || "page scrolls sideways");
    await context.close();
  }

  // The engine cannot load: say so, keep the score.
  {
    const { page, context } = await openPage();
    await page.route("**/*.wasm", (route) => route.abort());
    await press(page, "Describe");
    await page.locator("[data-try-failed]").waitFor({ state: "visible", timeout: 5000 }).catch(() => fail(where, "no message when the engine fails to load"));
    if (!(await page.locator("#try-ptf").inputValue()).startsWith("ptf 1")) fail(where, "the score is gone after a failed load");
    await context.close();
  }

  // JavaScript off: the starter score and the note, and no controls.
  {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const p = await ctx.newPage();
    await p.goto(BASE);
    if (!(await p.locator("[data-try-nojs]").isVisible())) fail(where, "no note with JavaScript off");
    if (!(await p.locator("#try-ptf").inputValue()).includes('title "Try me"')) fail(where, "no starter score with JavaScript off");
    if (await p.getByRole("button", { name: "Describe" }).isVisible()) fail(where, "buttons show with JavaScript off");
    await ctx.close();
  }
  console.log("\nTry it: checked");
} catch (err) {
  // A step that times out (the engine never answered, say) is a failure like the others.
  fail("try it", `stopped: ${err.message.split("\n")[0]}`);
}

await browser.close();
server.close();

if (failures.length) {
  console.error(`\n${failures.length} failure(s):\n` + failures.map((f) => "  " + f).join("\n"));
  process.exit(1);
}
console.log("\nAll checks passed.");
