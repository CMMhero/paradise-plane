import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { __unstable__loadDesignSystem } from "tailwindcss";
import { describe, expect, test } from "vite-plus/test";

const require = createRequire(import.meta.url);
const SRC = import.meta.dirname;

/** Tailwind design system for `css`, resolving `@import "tailwindcss"` and relative files. */
async function designSystem(css: string) {
  return __unstable__loadDesignSystem(css, {
    base: SRC,
    async loadStylesheet(id, base) {
      const path = id === "tailwindcss" ? require.resolve("tailwindcss/index.css") : join(base, id);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
}

/**
 * What Plaza's old web app could write: the default theme plus shadcn's colour names and
 * tw-animate's classes. A class this knows and Space does not is a leftover to rewrite.
 */
const LEGACY = `
@import "tailwindcss";
@custom-variant data-open (&[data-state=open]);
@custom-variant data-closed (&[data-state=closed]);
@theme inline {
  ${[
    "background",
    "foreground",
    "card",
    "card-foreground",
    "popover",
    "popover-foreground",
    "primary",
    "primary-foreground",
    "secondary",
    "secondary-foreground",
    "muted",
    "muted-foreground",
    "accent",
    "accent-foreground",
    "destructive",
    "border",
    "input",
    "ring",
    "sidebar",
    "sidebar-foreground",
    "sidebar-accent",
    "sidebar-primary",
    "sidebar-border",
  ]
    .map((name) => `--color-${name}: red;`)
    .join("\n")}
  --animate-shake: shake 1s;
}
@utility animate-in { --tw-legacy: 1; }
@utility animate-out { --tw-legacy: 1; }
@utility fade-in-* { --tw-legacy: --value(integer, [*]); }
@utility fade-out-* { --tw-legacy: --value(integer, [*]); }
@utility zoom-in-* { --tw-legacy: --value(integer, [*]); }
@utility zoom-out-* { --tw-legacy: --value(integer, [*]); }
@utility slide-in-from-* { --tw-legacy: --value(integer, [*]); }
`;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test(-util)?\.ts$/.test(entry.name) ? [path] : [];
  });
}

/** Every whitespace-separated word inside a string or template literal. */
function candidates(source: string): string[] {
  const words = new Set<string>();
  for (const [, , body] of source.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
    for (const word of body!.split(/\s+/)) if (word) words.add(word);
  }
  return [...words];
}

describe("Space's Tailwind vocabulary", () => {
  test("every class Plaza uses is one Space's theme knows", async () => {
    const [legacy, space] = await Promise.all([
      designSystem(LEGACY),
      designSystem(`@import "tailwindcss";\n@import "./theme/space-theme.css";`),
    ]);
    const unknown: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const words = candidates(readFileSync(file, "utf8"));
      const inLegacy = legacy.candidatesToCss(words);
      const inSpace = space.candidatesToCss(words);
      words.forEach((word, i) => {
        if (inLegacy[i] !== null && inSpace[i] === null) unknown.push(`${file.slice(SRC.length + 1)}: ${word}`);
      });
    }
    expect(unknown, "rewrite these with scripts/space-dialect.ts or by hand (README, Styling)").toEqual([]);
  });
});
