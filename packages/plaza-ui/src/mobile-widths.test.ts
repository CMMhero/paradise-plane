import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vite-plus/test";

const SRC = import.meta.dirname;
/** Phone content width at 390px with 16px gutters. */
const PHONE = 358;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

/** Pixels a fixed-width utility asks for, or 0 when the word is not one, or is behind a breakpoint. */
function fixedWidth(word: string): number {
  const match = /^(?:min-w|w)-(?:\[(\d+(?:\.\d+)?)(px|rem)\]|(\d+))$/.exec(word);
  if (!match) return 0;
  if (match[3]) return Number(match[3]) * 4;
  return Number(match[1]) * (match[2] === "rem" ? 16 : 1);
}

describe("mobile widths", () => {
  test("no class pins a width wider than a phone without a breakpoint prefix", () => {
    const wide: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const source = readFileSync(file, "utf8");
      for (const [, , body] of source.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
        for (const word of body!.split(/\s+/)) {
          if (fixedWidth(word) > PHONE) wide.push(`${file.slice(SRC.length + 1)}: ${word}`);
        }
      }
    }
    expect(wide, "use max-w-*, w-full or a sm:/md: prefix so a 390px screen does not scroll sideways").toEqual([]);
  });
});
