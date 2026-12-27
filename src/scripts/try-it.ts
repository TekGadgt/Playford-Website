// "Try it": runs Playford's WebAssembly engine on the text in the text area and shows
// each result under the CLI command that prints the same thing.
//
// - The engine is imported and instantiated only when a button is first pressed.
// - Native buttons, text area and input; no key handlers, so Tab always moves on.
// - Results go to the output region. A polite live region says the short ones in full
//   and a summary of the long ones.
// - PTF errors are listed under the text area (linked with aria-describedby), with the
//   line in words and a button that puts the cursor there.

import wasmUrl from "../vendor/playford-wasm/playford_wasm_bg.wasm?url";
import type { Playford, Problem as ProblemType } from "../vendor/playford-wasm/playford_wasm.js";

type Engine = typeof import("../vendor/playford-wasm/playford_wasm.js");

interface Example {
  label: string;
  file: string;
  voiceParts: string[];
  text: string;
}

/** Announced in full up to this length; longer results get a summary. */
const SHORT = 160;
/** Oldest output entries are dropped past this many. */
const MAX_ENTRIES = 40;

let engine: Promise<Engine> | null = null;

function loadEngine(): Promise<Engine> {
  engine ??= (async () => {
    const m = await import("../vendor/playford-wasm/playford_wasm.js");
    await m.default({ module_or_path: wasmUrl });
    return m;
  })();
  // A failed load can be tried again on the next press.
  engine.catch(() => {
    engine = null;
  });
  return engine;
}

/** A command-line argument, quoted if it needs to be. */
function arg(s: string): string {
  return /^[\w.,/:+-]+$/.test(s) ? s : `"${s.replace(/(["\\$`])/g, "\\$1")}"`;
}

/** Character offset of a 1-based line and column (columns count characters). */
function offsetOf(text: string, line: number, column = 1): number {
  let offset = 0;
  for (let l = 1; l < line; l++) {
    const next = text.indexOf("\n", offset);
    if (next < 0) return text.length;
    offset = next + 1;
  }
  const lineEnd = text.indexOf("\n", offset) < 0 ? text.length : text.indexOf("\n", offset);
  // Walk by code points, so a column after an emoji or other astral character is right.
  let i = offset;
  for (let c = 1; c < column && i < lineEnd; c++) i += text.codePointAt(i)! > 0xffff ? 2 : 1;
  return i;
}

export function setUpTryIt(root: HTMLElement): void {
  if (typeof WebAssembly !== "object") return; // the no-JavaScript note stays up

  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const examples: Example[] = JSON.parse(q<HTMLScriptElement>("[data-try-examples]").textContent!);
  const textarea = q<HTMLTextAreaElement>("#try-ptf");
  const partsInput = q<HTMLInputElement>("#try-parts");
  const errorsBox = q<HTMLElement>("[data-try-errors]");
  const output = q<HTMLElement>("[data-try-output]");
  const status = q<HTMLElement>("[data-try-status]");
  const failed = q<HTMLElement>("[data-try-failed]");

  let example = examples[0]!;
  let score: Playford | null = null;
  /** The text `score` was made from, or last wrote back. Any other text starts afresh. */
  let scoreText = "";
  /** Presses run one at a time, in order, even while the engine is loading. */
  let queue: Promise<void> = Promise.resolve();

  textarea.readOnly = false;
  for (const el of root.querySelectorAll<HTMLElement>("[data-try-controls]")) el.hidden = false;
  q<HTMLElement>("[data-try-nojs]").hidden = true;

  // ---- Output and announcements ----

  function say(message: string): void {
    // Cleared first so the same message twice is announced twice.
    status.textContent = "";
    window.setTimeout(() => (status.textContent = message), 50);
  }

  function summary(what: string, text: string): string {
    const lines = text.replace(/\n+$/, "").split("\n");
    if (lines.length === 1 && lines[0]!.length <= SHORT) return lines[0]!;
    const firstLine = lines[0]!.length > SHORT ? `${lines[0]!.slice(0, SHORT)}…` : lines[0]!;
    const count = lines.length === 1 ? "1 long line" : `${lines.length} lines`;
    return `${what}: ${count} in the output. It starts: ${firstLine}`;
  }

  function entry(command: string, body: { text?: string; note?: string; problem?: string }): void {
    output.querySelector(".placeholder")?.remove();
    const div = document.createElement("div");
    div.className = "entry";
    const cmd = document.createElement("p");
    cmd.className = "cmd";
    const code = document.createElement("code");
    code.textContent = command;
    cmd.append(code);
    div.append(cmd);
    if (body.problem !== undefined) {
      const label = document.createElement("p");
      label.className = "problem problem-label";
      label.textContent = "Problem:";
      const pre = document.createElement("pre");
      pre.className = "problem";
      pre.textContent = body.problem;
      div.append(label, pre);
    }
    if (body.text !== undefined) {
      const pre = document.createElement("pre");
      pre.textContent = body.text.replace(/\n+$/, "");
      div.append(pre);
    }
    if (body.note !== undefined) {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = body.note;
      div.append(note);
    }
    output.append(div);
    while (output.querySelectorAll(".entry").length > MAX_ENTRIES) output.querySelector(".entry")!.remove();
    output.scrollTop = output.scrollHeight;
  }

  // ---- PTF errors, tied to the text area ----

  function clearErrors(): void {
    errorsBox.replaceChildren();
    textarea.removeAttribute("aria-invalid");
  }

  function showErrors(problem: ProblemType): void {
    clearErrors();
    const errors = problem.errors;
    if (errors.length === 0) return;
    textarea.setAttribute("aria-invalid", "true");
    const intro = document.createElement("p");
    intro.textContent = errors.length === 1 ? "The score has a problem:" : `The score has ${errors.length} problems:`;
    const list = document.createElement("ul");
    for (const e of errors) {
      const li = document.createElement("li");
      const where = [
        e.line !== undefined ? `Line ${e.line}` : null,
        e.column !== undefined ? `column ${e.column}` : null,
        e.bar !== undefined ? `bar ${e.bar}` : null,
      ].filter(Boolean);
      li.append(`${where.length ? where.join(", ") + ": " : ""}${e.message}.`);
      if (e.hint) li.append(` Hint: ${e.hint}.`);
      if (e.line !== undefined) {
        const go = document.createElement("button");
        go.type = "button";
        go.textContent = `Go to line ${e.line}`;
        const line = e.line;
        const column = e.column;
        go.addEventListener("click", () => {
          const start = offsetOf(textarea.value, line, column ?? 1);
          const token = /^\S*/.exec(textarea.value.slice(start))![0].length;
          textarea.focus();
          textarea.setSelectionRange(start, start + token);
        });
        li.append(go);
      }
      list.append(li);
      e.free();
    }
    errorsBox.append(intro, list);
  }

  // ---- The score ----

  function dropScore(): void {
    score?.free();
    score = null;
  }

  /** The score for the text area's text, made afresh if the text changed. */
  function currentScore(m: Engine, command: string): Playford | null {
    if (score && textarea.value === scoreText) return score;
    dropScore();
    try {
      score = new m.Playford(textarea.value, example.file);
      scoreText = textarea.value;
      clearErrors();
      return score;
    } catch (e) {
      if (!(e instanceof m.Problem)) throw e;
      const text = e.text;
      const firstError = e.errors[0];
      const where = firstError?.line !== undefined ? ` on line ${firstError.line}` : "";
      const message = firstError ? firstError.message : text;
      firstError?.free();
      showErrors(e);
      e.free();
      entry(command, { problem: text });
      say(`The score has a problem${where}: ${message}. It is listed under the text box.`);
      return null;
    }
  }

  /** Writes the score back into the text area after a change. */
  function writeBack(s: Playford): void {
    textarea.value = s.show();
    scoreText = textarea.value;
  }

  type Act = (s: Playford) => { text?: string; note?: string; after?: string };

  function run(command: string, what: string, act: Act): void {
    queue = queue.then(() => runNow(command, what, act)).catch((err) => console.error(err));
  }

  async function runNow(command: string, what: string, act: Act): Promise<void> {
    let m: Engine;
    if (engine === null) say("Loading Playford's engine.");
    try {
      m = await loadEngine();
      failed.hidden = true;
    } catch (err) {
      console.error(err);
      failed.hidden = false;
      return;
    }
    const s = currentScore(m, command);
    if (!s) return;
    try {
      const r = act(s);
      entry(command, r);
      const spoken = r.text !== undefined ? summary(what, r.text) : (r.note ?? "");
      say(r.after ? `${spoken} ${r.after}` : spoken);
    } catch (e) {
      if (!(e instanceof m.Problem)) throw e;
      const text = e.text;
      e.free();
      entry(command, { problem: text });
      say(`Problem: ${text}`);
    }
  }

  /** Puts a new text in the text area, after any presses still waiting to run. */
  function load(text: string, message: string, then?: () => void): void {
    queue = queue.then(() => {
      dropScore();
      clearErrors();
      textarea.value = text;
      then?.();
      say(message);
    });
  }

  const stem = () => example.file.replace(/\.ptf$/, "");

  function download(bytes: BlobPart, type: string, name: string): void {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const actions: Record<string, () => void> = {
    voice: () => {
      const parts = partsInput.value.split(",").map((p) => p.trim()).filter(Boolean);
      const command = `$ playford voice ${example.file}${parts.map((p) => ` --part ${arg(p)}`).join("")}`;
      run(command, "Voice the chords", (s) => {
        const text = s.voice(parts, false, null);
        writeBack(s);
        return { text, after: "The text box has the new score." };
      });
    },
    describe: () =>
      run(`$ playford describe ${example.file} --full`, "Describe", (s) => ({ text: s.describe(null, null, true, false) })),
    analyze: () => run(`$ playford analyze ${example.file}`, "Analyze", (s) => ({ text: s.analyze(null) })),
    undo: () =>
      run("> undo", "Undo", (s) => {
        const text = s.undo();
        writeBack(s);
        return { text, after: "The text box has the score as it was." };
      }),
    redo: () =>
      run("> redo", "Redo", (s) => {
        const text = s.redo();
        writeBack(s);
        return { text, after: "The text box has the score again." };
      }),
    reset: () => load(example.text, `The text box has the ${example.label} example again, as it started.`),
    musicxml: () =>
      run(`$ playford export ${example.file}`, "Download MusicXML", (s) => {
        const name = `${stem()}.musicxml`;
        download(s.musicxml(), "application/vnd.recordare.musicxml+xml", name);
        return { note: `Your browser saves ${name}.` };
      }),
    midi: () =>
      run(`$ playford export ${example.file} -o ${stem()}.mid`, "Download MIDI", (s) => {
        const name = `${stem()}.mid`;
        download(s.midi() as Uint8Array<ArrayBuffer>, "audio/midi", name);
        return { note: `Your browser saves ${name}.` };
      }),
  };

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button || !root.contains(button)) return;
    const { action, move, example: exampleIndex } = button.dataset;
    if (action) actions[action]?.();
    else if (move) run(`> ${move}`, button.textContent!.trim(), (s) => ({ text: s.move(move) }));
    else if (exampleIndex !== undefined) {
      const chosen = examples[Number(exampleIndex)]!;
      load(chosen.text, `Loaded the ${chosen.label} example, ${chosen.file}, into the text box.`, () => {
        example = chosen;
        partsInput.value = chosen.voiceParts.join(", ");
      });
    }
  });
}
