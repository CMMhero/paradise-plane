import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { expect, test } from "vite-plus/test";

/**
 * A bundler drops `import "./x"` unless package.json's `sideEffects` names the file: it works in dev and in tests,
 * and is silently gone in production.
 */
test("every module imported only for what it does is named in sideEffects", () => {
  const { sideEffects } = JSON.parse(readFileSync(join(__dirname, "../package.json"), "utf8")) as {
    sideEffects: string[];
  };
  const missing: string[] = [];
  for (const file of readdirSync(__dirname, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
    for (const [, path] of readFileSync(join(__dirname, file), "utf8").matchAll(/^import "(\.[^"]+)";/gm)) {
      if (path!.endsWith(".css")) continue;
      if (!sideEffects.some((entry) => entry.endsWith(`/${basename(path!)}.ts`))) missing.push(`${file}: ${path}`);
    }
  }
  expect(missing).toEqual([]);
});
