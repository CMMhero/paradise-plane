import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";

// Space's --bg-inverse is 80% alpha, so the tip must not fill itself with it straight.
test("the tip and its arrow fill with an opaque colour", () => {
  const source = readFileSync(new URL("./tooltip.tsx", import.meta.url), "utf8");
  expect(source).not.toMatch(/[" ]bg-inverse[" ]|fill-\(--bg-inverse\)/);
  expect(source).toContain("[--tip:oklch(from_var(--bg-inverse)_l_c_h/1)]");
  expect(source).toContain("bg-(--tip) fill-(--tip)");
});
