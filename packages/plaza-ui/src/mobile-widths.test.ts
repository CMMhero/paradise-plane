import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vite-plus/test";

const SRC = import.meta.dirname;
/** Content width of the narrowest phone we support (320px) with 16px gutters. */
const PHONE = 288;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith(".tsx") && !entry.name.endsWith(".test.tsx") ? [path] : [];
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
      // A table inside `TableScroll` may keep a minimum width: it scrolls in its own region.
      const scrolls = source.includes("<TableScroll");
      for (const [, , body] of source.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
        const words = body!.split(/\s+/);
        // A width capped to the screen in the same class list (`w-80 max-w-[calc(100vw-1rem)]`) is fine.
        const capped = words.some((word) => /^max-w-(?:full|\[calc\(100(?:vw|%)-[^\]]+\]|\[min\()/.test(word));
        if (capped) continue;
        for (const word of words) {
          if (scrolls && word.startsWith("min-w-")) continue;
          if (fixedWidth(word) > PHONE) wide.push(`${file.slice(SRC.length + 1)}: ${word}`);
        }
      }
    }
    expect(wide, "use max-w-*, w-full or a sm:/md: prefix so a 320px screen does not scroll sideways").toEqual([]);
  });
});
