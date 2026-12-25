import { globSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test } from "vite-plus/test";

/**
 * Every stylesheet is global once its page has loaded, so a class name used by two features breaks one of
 * them only after the other was visited (the sorting games' `.pz-tray` once cut profiles into four columns).
 * Files of one folder may share a name; the pack stage dresses the trading card on purpose.
 */
test("no class name is declared by two different features", () => {
  const root = new URL("../", import.meta.url).pathname;
  const owners = new Map<string, Set<string>>();
  for (const file of globSync("**/*.css", { cwd: root })) {
    const css = readFileSync(root + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, selectors] of css.matchAll(/([^{};]+)\{/g)) {
      for (const selector of selectors!.split(",")) {
        const name = /^\s*\.([a-zA-Z][\w-]*)\s*$/.exec(selector)?.[1];
        if (!name || name.startsWith("tcg-")) continue;
        owners.set(name, (owners.get(name) ?? new Set()).add(dirname(file)));
      }
    }
  }
  expect(owners.size).toBeGreaterThan(100);
  expect([...owners].filter(([, folders]) => folders.size > 1).map(([name]) => name)).toEqual([]);
  // It reads every stylesheet and source file, which takes a while on a busy machine.
}, 30_000);
