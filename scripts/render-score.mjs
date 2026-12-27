// Renders the first two bars of playford-brand/examples/four-bars.musicxml to SVG with
// Verovio, after checking that the notes Verovio read match four-bars.ptf.
//
//   npm run render:score
//
// Verovio runs here only; the browser gets the committed SVG. Re-run after changing
// the example or upgrading Verovio, and commit the result.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import createVerovioModule from "verovio/wasm";
import { VerovioToolkit } from "verovio/esm";

const ROOT = process.cwd();
const MUSICXML = join(ROOT, "playford-brand/examples/four-bars.musicxml");
const PTF = join(ROOT, "playford-brand/examples/four-bars.ptf");
const OUT = join(ROOT, "src/assets/scores/four-bars-1-2.svg");
const BARS = 2;

// --- What the PTF says -----------------------------------------------------------

/** Events per staff and bar, as { dur, dots, pitches: ["c4", "c#4", ...] } or rests. */
function ptfBars(text) {
  const staves = {};
  let harmony = [];
  for (const line of text.split("\n")) {
    const m = /^(\S+) (\d+)-(\d+):\s*\|(.*)\|$/.exec(line);
    if (!m) continue;
    const [, head, first, , body] = m;
    if (first !== "1") throw new Error(`Expected bars from 1: ${line}`);
    const cells = body.split("|").map((c) => c.trim()).slice(0, BARS);
    if (head === "global") continue;
    if (head === "harmony") {
      harmony = cells.map((c) => c.split(/\s+/).filter(Boolean).map((s) => s.split(":")[0]));
      continue;
    }
    const staff = /\.(\d+)$/.exec(head)?.[1] ?? "1";
    staves[staff] = cells.map((cell) => {
      const events = [];
      for (const tok of cell.match(/<[^>]+>:\S+|\S+/g) ?? []) {
        const [what, len] = tok.split(":");
        const dur = len.replace(/\.+$/, "");
        const dots = len.length - dur.length;
        if (what === "R" || what.startsWith("r")) {
          events.push({ rest: true, dur, dots });
          continue;
        }
        const notes = what.replace(/[<>]/g, "").trim().split(/\s+/);
        events.push({ dur, dots, pitches: notes.map(normPtfPitch).sort() });
      }
      return events;
    });
  }
  return { staves, harmony };
}

function normPtfPitch(p) {
  const m = /^([A-G])(##|#|bb|b)?(-?\d+)/.exec(p);
  if (!m) throw new Error(`Unreadable PTF pitch ${p}`);
  return `${m[1].toLowerCase()}${m[2] ?? ""}${m[3]}`;
}

// --- What Verovio read -----------------------------------------------------------

const ACCID = { s: "#", ss: "##", x: "##", f: "b", ff: "bb", n: "" };

/** The same shape as ptfBars, from Verovio's MEI. */
function meiBars(mei) {
  const staves = {};
  const harmony = [];
  const measures = [...mei.matchAll(/<measure\b[^>]*\bn="(\d+)"[^>]*>([\s\S]*?)<\/measure>/g)];
  for (const [, n, body] of measures) {
    const bar = Number(n) - 1;
    if (bar >= BARS) continue;
    for (const [, s, staffBody] of body.matchAll(/<staff\b[^>]*\bn="(\d+)"[^>]*>([\s\S]*?)<\/staff>/g)) {
      const events = [];
      // Walk the tags in order: a chord collects its notes; a note outside a chord is an event.
      let chord = null;
      let note = null;
      for (const [tag] of staffBody.matchAll(/<\/?(?:chord|note|rest|mRest|accid)\b[^>]*>/g)) {
        const attr = (name) => new RegExp(`\\b${name.replace(".", "\\.")}="([^"]*)"`).exec(tag)?.[1];
        if (tag.startsWith("<chord")) chord = { dur: attr("dur"), dots: Number(attr("dots") ?? 0), pitches: [] };
        else if (tag.startsWith("</chord")) {
          chord.pitches.sort();
          events.push(chord);
          chord = null;
        } else if (tag.startsWith("<note")) {
          note = { pname: attr("pname"), oct: attr("oct"), accid: attr("accid") ?? attr("accid.ges"), dur: attr("dur"), dots: Number(attr("dots") ?? 0) };
          if (tag.endsWith("/>")) finishNote();
        } else if (tag.startsWith("<accid")) {
          if (note) note.accid = attr("accid") ?? attr("accid.ges") ?? note.accid;
        } else if (tag.startsWith("</note")) finishNote();
        else if (tag.startsWith("<rest")) events.push({ rest: true, dur: attr("dur"), dots: Number(attr("dots") ?? 0) });
        else if (tag.startsWith("<mRest")) events.push({ rest: true, dur: "1", dots: 0 });
      }
      function finishNote() {
        const pitch = `${note.pname}${ACCID[note.accid] ?? ""}${note.oct}`;
        if (chord) chord.pitches.push(pitch);
        else events.push({ dur: note.dur, dots: note.dots, pitches: [pitch] });
        note = null;
      }
      (staves[s] ??= [])[bar] = events;
    }
    harmony[bar] = [...body.matchAll(/<harm\b[^>]*>([^<]*)<\/harm>/g)].map((h) => h[1].trim());
  }
  return { staves, harmony };
}

// --- Render and compare ------------------------------------------------------------

const tk = new VerovioToolkit(await createVerovioModule());
tk.setOptions({
  xmlIdSeed: 1, // the same SVG on every run, so the committed file only changes when the music does
  breaks: "none",
  adjustPageHeight: true,
  adjustPageWidth: true,
  header: "none",
  footer: "none",
  scale: 40,
  pageMarginTop: 40,
  pageMarginBottom: 10,
  pageMarginLeft: 40,
  pageMarginRight: 40,
  svgViewBox: true,
  svgRemoveXlink: true,
  svgBoundingBoxes: false,
});
if (!tk.loadData(readFileSync(MUSICXML, "utf8"))) throw new Error("Verovio could not read the MusicXML");
tk.select({ measureRange: `1-${BARS}` });
tk.redoLayout();

const want = ptfBars(readFileSync(PTF, "utf8"));
const got = meiBars(tk.getMEI({}));
const show = (x) => JSON.stringify(x);
const problems = [];
for (const staff of Object.keys(want.staves)) {
  for (let bar = 0; bar < BARS; bar++) {
    const w = show(want.staves[staff][bar]);
    const g = show(got.staves[staff]?.[bar]);
    if (w !== g) problems.push(`staff ${staff}, bar ${bar + 1}:\n  PTF      ${w}\n  Verovio  ${g}`);
  }
}
if (Object.keys(got.staves).length !== Object.keys(want.staves).length) problems.push(`staves: PTF ${Object.keys(want.staves)}, Verovio ${Object.keys(got.staves)}`);
for (let bar = 0; bar < BARS; bar++) {
  if (show(want.harmony[bar]) !== show(got.harmony[bar])) problems.push(`harmony, bar ${bar + 1}: PTF ${show(want.harmony[bar])}, Verovio ${show(got.harmony[bar])}`);
}
if (problems.length) {
  console.error("The engraved bars do not match the PTF:\n" + problems.join("\n"));
  process.exit(1);
}

if (tk.getPageCount() !== 1) throw new Error(`Expected one page, got ${tk.getPageCount()}`);
let svg = tk.renderToSVG(1);
// Black on white in both themes (BRAND.md): Verovio draws in currentColor from a
// color attribute; pin it to black so nothing can inherit a theme colour.
if (!/color="black"/.test(svg)) throw new Error("Verovio no longer sets color=\"black\"; check the SVG's colours");
svg = svg.replace(/<desc>Engraved by Verovio [^<]*<\/desc>/, `<desc>Bars 1 to ${BARS} of four-bars.musicxml, engraved by Verovio ${tk.getVersion()}</desc>`);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, svg.trim() + "\n");
const counts = Object.entries(got.staves).map(([s, bars]) => `staff ${s}: ${bars.flat().length} events`).join(", ");
console.log(`Notes match the PTF (${counts}; harmony ${got.harmony.flat().join(" ")}).`);
console.log(`Wrote ${OUT.replace(ROOT + "/", "")} (${svg.length} bytes, Verovio ${tk.getVersion()}).`);
