// Checks the "Try it" examples against the real CLI: every command the demo shows is run
// with the installed `playford` and with the vendored WebAssembly engine, and the
// outputs must match exactly. Run with `npm run check:examples`; needs `playford` on
// PATH, built from the commit in src/vendor/playford-wasm/SOURCE_COMMIT.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EXAMPLES } from "../src/data/tryExamples.ts";
import { initSync, Playford, Problem } from "../src/vendor/playford-wasm/playford_wasm.js";

const VENDOR = new URL("../src/vendor/playford-wasm/", import.meta.url);
initSync({ module: readFileSync(new URL("playford_wasm_bg.wasm", VENDOR)) });

const MOVES = ["where", "next", "next bar", "prev bar", "prev", "down", "up", "down", "next bar"];

const dir = mkdtempSync(join(tmpdir(), "playford-examples-"));
let failures = 0;

/** Runs the CLI in the scratch folder; returns what it printed, stdout then stderr. */
function cli(args, input) {
  const r = spawnSync("playford", args, { cwd: dir, input, encoding: "utf8" });
  if (r.error) throw r.error;
  return { out: (r.stdout + r.stderr).replace(/\n$/, ""), status: r.status };
}

/** What the engine says, or the Problem's text the way the page shows it. */
function engine(f) {
  try {
    return f();
  } catch (e) {
    if (e instanceof Problem) return e.text;
    throw e;
  }
}

/** Compares text as the page shows it: one trailing newline makes no difference. */
function same(label, cliOut, wasmOut) {
  if (cliOut.replace(/\n$/, "") === wasmOut.replace(/\n$/, "")) {
    console.log(`  ok    ${label}`);
    return;
  }
  failures++;
  console.log(`  FAIL  ${label}\n    cli:  ${JSON.stringify(cliOut)}\n    wasm: ${JSON.stringify(wasmOut)}`);
}

function sameBytes(label, file, bytes) {
  const want = readFileSync(join(dir, file));
  same(label, want.toString("base64"), Buffer.from(bytes).toString("base64"));
}

try {
  for (const ex of EXAMPLES) {
    console.log(`${ex.file}`);
    const text = readFileSync(new URL(`../${ex.path}`, import.meta.url), "utf8");
    // `playford voice` changes the file, so keep the original under another name too.
    writeFileSync(join(dir, ex.file), text);
    writeFileSync(join(dir, `original-${ex.file}`), text);

    let score;
    try {
      score = new Playford(text, ex.file);
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      const c = cli(["check", ex.file]);
      same("check (fails)", c.out, e.text);
      if (!ex.broken) {
        failures++;
        console.log("  FAIL  this example should load");
      }
      if (e.errors.length === 0) {
        failures++;
        console.log("  FAIL  the problem has no PTF errors to point at");
      }
      for (const p of e.errors) {
        if (p.line === undefined) {
          failures++;
          console.log(`  FAIL  error without a line: ${p.text}`);
        }
      }
      continue;
    }
    if (ex.broken) {
      failures++;
      console.log("  FAIL  this example should not load");
      continue;
    }

    same("check", cli(["check", ex.file]).out, score.check());
    same("describe --full", cli(["describe", ex.file, "--full"]).out, engine(() => score.describe(null, null, true, false)));
    same("analyze", cli(["analyze", ex.file]).out, engine(() => score.analyze(null)));

    // Moves, as typed in `playford shell` (one line printed per move).
    const shell = cli(["shell", ex.file], MOVES.join("\n") + "\nquit\n");
    const fresh = new Playford(text, ex.file);
    same(`shell: ${MOVES.join(", ")}`, shell.out, MOVES.map((m) => engine(() => fresh.move(m))).join("\n"));
    same("shell: undo, redo (nothing to step)", cli(["shell", ex.file], "undo\nredo\nquit\n").out, [engine(() => fresh.undo()), engine(() => fresh.redo())].join("\n"));
    fresh.free();

    // Voice, then everything again on the voiced score (`playford voice` saves the file).
    const voiceArgs = ex.voiceParts.flatMap((p) => ["--part", p]);
    same(`voice ${voiceArgs.join(" ")}`, cli(["voice", ex.file, ...voiceArgs]).out, engine(() => score.voice(ex.voiceParts, false, null)));
    same("show (voiced)", cli(["show", ex.file]).out, score.show());
    same("describe --full (voiced)", cli(["describe", ex.file, "--full"]).out, engine(() => score.describe(null, null, true, false)));
    same("analyze (voiced)", cli(["analyze", ex.file]).out, engine(() => score.analyze(null)));

    const stem = ex.file.replace(/\.ptf$/, "");
    cli(["export", ex.file, "-o", `${stem}.musicxml`]);
    cli(["export", ex.file, "-o", `${stem}.mid`]);
    sameBytes("export MusicXML (voiced)", `${stem}.musicxml`, new TextEncoder().encode(score.musicxml()));
    sameBytes("export MIDI (voiced)", `${stem}.mid`, score.midi());

    // Undo puts back the original score, as the original file shows it.
    engine(() => score.undo());
    const original = `original-${ex.file}`;
    same("show after undo", cli(["show", original]).out, score.show());
    score.free();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failures > 0) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll examples match the CLI.");
