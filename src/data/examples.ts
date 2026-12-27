import fourBarsPtf from "../../playford-brand/examples/four-bars.ptf?raw";
import fourBarsDescribed from "../../playford-brand/examples/four-bars-described.txt?raw";

/**
 * The first `bars` bars of a PTF document whose lines all start at bar 1.
 * Header lines are kept as they are; each bar line keeps its first `bars` cells
 * exactly as written, and its range becomes `1-<bars>`. Throws on anything it does
 * not expect, so a changed example fails the build instead of showing wrong text.
 */
export function firstBars(ptf: string, bars: number): string {
  return ptf
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => {
      const m = /^(\S+(?:\.\d+)?(?:\/v\d+)?) 1-(\d+):(\s*)\|(.*)\|$/.exec(line);
      if (!m) {
        if (/^\S+ \d+(-\d+)?:/.test(line)) throw new Error(`Unexpected bar line: ${line}`);
        return line;
      }
      const [, head, last, gap, body] = m;
      const cells = body.split("|");
      if (cells.length !== Number(last) || cells.length < bars) {
        throw new Error(`Bar count does not match range: ${line}`);
      }
      return `${head} 1-${bars}:${gap}|${cells.slice(0, bars).join("|")}|`;
    })
    .join("\n");
}

/** The description lines for the given bars, exactly as `playford describe --full` wrote them. */
export function describedBars(text: string, bars: number): string[] {
  const lines = text.split("\n");
  return Array.from({ length: bars }, (_, i) => {
    const line = lines.find((l) => l.startsWith(`Bar ${i + 1}.`) || l.startsWith(`Bar ${i + 1},`));
    if (!line) throw new Error(`No description for bar ${i + 1}`);
    return line;
  });
}

export const twoBars = {
  ptf: firstBars(fourBarsPtf, 2),
  described: describedBars(fourBarsDescribed, 2),
};
