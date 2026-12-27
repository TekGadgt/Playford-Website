/* tslint:disable */
/* eslint-disable */

/**
 * One score being worked on.
 */
export class Playford {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The key, chords and checks, in some bars ("5" or "5-12") or all.
     */
    analyze(bars?: string | null): string;
    /**
     * What `playford check` says: the parts, staves, bars and events.
     */
    check(): string;
    /**
     * The score, some bars ("5" or "5-12") or a part, in words; in full, a bar to a
     * line. Transposing parts at written pitch unless `concert`.
     */
    describe(bars: string | null | undefined, part: string | null | undefined, full: boolean, concert: boolean): string;
    /**
     * The score as a standard MIDI file.
     */
    midi(): Uint8Array;
    /**
     * Moves or reads, as `playford shell` does: `where`, `next`, `prev`,
     * `next bar`, `prev bar`, `up`, `down`, and the shell's other moves (`go 3`,
     * `start`, `next part`, ...). Says where it lands.
     */
    move(command: string): string;
    /**
     * The score as MusicXML 4.0.
     */
    musicxml(): string;
    /**
     * Loads PTF text. `name` is what messages call it (default `score.ptf`).
     */
    constructor(text: string, name?: string | null);
    /**
     * Steps forward again: "redo: LABEL", then what changed.
     */
    redo(): string;
    /**
     * The score as PTF without IDs.
     */
    show(): string;
    /**
     * Steps back: "undo: LABEL", then what changed.
     */
    undo(): string;
    /**
     * Voices the harmony into the parts named, highest first: what changed, then
     * a line for anything the voicer could not do and anything the checks found.
     * `chorale` voices a two-staff part in four parts instead of as a keyboard
     * accompaniment.
     */
    voice(parts: string[], chorale: boolean, bars?: string | null): string;
    /**
     * Whether there is a step to redo.
     */
    readonly canRedo: boolean;
    /**
     * Whether there is a step to undo.
     */
    readonly canUndo: boolean;
}

/**
 * What went wrong: `text` as the CLI prints it, and for PTF errors, each one on its
 * own so a page can point at the line.
 */
export class Problem {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Each PTF error on its own (empty for other problems).
     */
    readonly errors: PtfProblem[];
    /**
     * The whole message, as the CLI prints it (several lines for several errors).
     */
    readonly text: string;
}

/**
 * One error in PTF text.
 */
export class PtfProblem {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The bar number, for errors in the music.
     */
    readonly bar: number | undefined;
    /**
     * 1-based column, in characters.
     */
    readonly column: number | undefined;
    /**
     * How to fix it, when there is a hint.
     */
    readonly hint: string | undefined;
    /**
     * 1-based line, if the error has one place.
     */
    readonly line: number | undefined;
    readonly message: string;
    /**
     * The error as the CLI prints it: `NAME:LINE:COLUMN: bar N: message`, then the
     * hint.
     */
    readonly text: string;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_playford_free: (a: number, b: number) => void;
    readonly __wbg_problem_free: (a: number, b: number) => void;
    readonly __wbg_ptfproblem_free: (a: number, b: number) => void;
    readonly playford_analyze: (a: number, b: number, c: number) => [number, number, number, number];
    readonly playford_canRedo: (a: number) => number;
    readonly playford_canUndo: (a: number) => number;
    readonly playford_check: (a: number) => [number, number];
    readonly playford_describe: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly playford_midi: (a: number) => [number, number];
    readonly playford_move: (a: number, b: number, c: number) => [number, number, number, number];
    readonly playford_musicxml: (a: number) => [number, number, number, number];
    readonly playford_new: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly playford_redo: (a: number) => [number, number, number, number];
    readonly playford_show: (a: number) => [number, number];
    readonly playford_undo: (a: number) => [number, number, number, number];
    readonly playford_voice: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly problem_errors: (a: number) => [number, number];
    readonly problem_text: (a: number) => [number, number];
    readonly ptfproblem_bar: (a: number) => number;
    readonly ptfproblem_column: (a: number) => number;
    readonly ptfproblem_hint: (a: number) => [number, number];
    readonly ptfproblem_line: (a: number) => number;
    readonly ptfproblem_message: (a: number) => [number, number];
    readonly ptfproblem_text: (a: number) => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
