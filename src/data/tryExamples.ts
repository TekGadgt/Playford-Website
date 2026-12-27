// The scores "Try it" can load. scripts/check-examples.mjs runs each through the real CLI
// and the WebAssembly engine and checks that they say the same thing.
// No imports, so Node can load this file directly for that script.

export interface TryExample {
  /** Button label. */
  label: string;
  /** The file name the commands use, as if the score were saved under it. */
  file: string;
  /** Where the text lives, from the repository root. */
  path: string;
  /** Parts "Voice the chords" writes into, highest first. */
  voiceParts: string[];
  /** True for the example with a mistake in it, which must not load. */
  broken: boolean;
}

export const EXAMPLES: TryExample[] = [
  { label: "Chords only", file: "starter.ptf", path: "playford-brand/examples/starter.ptf", voiceParts: ["Piano"], broken: false },
  { label: "Melody and chords", file: "melody.ptf", path: "src/examples/melody.ptf", voiceParts: ["Piano"], broken: false },
  { label: "Two mistakes", file: "mistakes.ptf", path: "src/examples/mistakes.ptf", voiceParts: ["Piano"], broken: true },
];
