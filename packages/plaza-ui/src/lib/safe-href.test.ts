import { describe, expect, test } from "vite-plus/test";
import { safeHref } from "./safe-href";

describe("safeHref", () => {
  test.each([
    "https://space.test/paradise/browse/OPS-12/",
    "http://intranet.test/a?b=1#c",
    "HTTPS://Space.test/x",
    "/paradise/plaza/arena?tab=leaderboard",
    "/",
    "/wiki/a page",
  ])("keeps %s", (url) => {
    expect(safeHref(url)).toBe(url);
  });

  test("trims surrounding spaces", () => {
    expect(safeHref("  https://space.test/x ")).toBe("https://space.test/x");
  });

  test.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "mailto:a@b.test",
    "//evil.test/x",
    "/\\evil.test/x",
    "/\t/evil.test",
    "relative/path",
    "?q=1",
    "#top",
    "",
    "   ",
    null,
    undefined,
  ])("refuses %j", (url) => {
    expect(safeHref(url)).toBeUndefined();
  });
});
