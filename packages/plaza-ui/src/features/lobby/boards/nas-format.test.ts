import { describe, expect, test } from "vite-plus/test";
import type { HostNasEntry } from "../../../host-lobby-tools";
import { nasCrumbs, nasDate, nasFilter, nasParent, nasPreview, nasSize, PREVIEW_LIMIT } from "./nas-format";

const entry = (name: string, extra: Partial<HostNasEntry> = {}): HostNasEntry => ({
  name,
  path: `Docs/${name}`,
  dir: false,
  size: 100,
  modifiedAt: "2026-12-01T08:30:00",
  ...extra,
});

describe("NAS paths", () => {
  test("crumbs carry the path each step opens", () => {
    expect(nasCrumbs("Finance/2026//Q4/")).toEqual([
      { name: "Finance", path: "Finance" },
      { name: "2026", path: "Finance/2026" },
      { name: "Q4", path: "Finance/2026/Q4" },
    ]);
    expect(nasCrumbs("")).toEqual([]);
  });

  test("parent stops at the top of the share", () => {
    expect(nasParent("Finance/2026")).toBe("Finance");
    expect(nasParent("Finance")).toBe("");
    expect(nasParent("")).toBeNull();
  });
});

describe("NAS rows", () => {
  test("sizes read like a file manager", () => {
    expect(nasSize(null)).toBe("");
    expect(nasSize(512)).toBe("512 B");
    expect(nasSize(1536)).toBe("1.5 KB");
    expect(nasSize(25 * 1024 * 1024)).toBe("25 MB");
  });

  test("dates are local, and missing or broken ones are empty", () => {
    expect(nasDate(null)).toBe("");
    expect(nasDate("not a date")).toBe("");
    expect(nasDate("2026-12-01T08:30:00", "en-GB")).toContain("2026");
  });

  test("the filter matches every word and keeps folders first", () => {
    const list = [entry("Stock report Dec.xlsx"), entry("Reports", { dir: true, size: null }), entry("notes.txt")];
    expect(nasFilter(list, "report").map((e) => e.name)).toEqual(["Reports", "Stock report Dec.xlsx"]);
    expect(nasFilter(list, "stock dec").map((e) => e.name)).toEqual(["Stock report Dec.xlsx"]);
    expect(nasFilter(list, "")).toHaveLength(3);
  });
});

describe("NAS previews", () => {
  test("images, PDFs and text get the lobby's own type; others and SVG get none", () => {
    expect(nasPreview(entry("a.PNG"))).toEqual({ kind: "image", type: "image/png" });
    expect(nasPreview(entry("a.pdf"))?.type).toBe("application/pdf");
    expect(nasPreview(entry("page.html.txt"))).toEqual({ kind: "text", type: "text/plain" });
    expect(nasPreview(entry("a.svg"))).toBeNull();
    expect(nasPreview(entry("a.html"))).toBeNull();
    expect(nasPreview(entry("a.xlsx"))).toBeNull();
    expect(nasPreview(entry("Reports", { dir: true }))).toBeNull();
  });

  test("files over the limit are download only", () => {
    expect(nasPreview(entry("big.txt", { size: PREVIEW_LIMIT.text + 1 }))).toBeNull();
    expect(nasPreview(entry("ok.txt", { size: PREVIEW_LIMIT.text }))).not.toBeNull();
  });
});

describe("NAS errors", () => {
  test("the code is read from any error's `code`, unknown ones are plain failures", async () => {
    const { HostNasError, nasErrorCode } = await import("../../../host-lobby-tools");
    expect(nasErrorCode(new HostNasError("signin", "Sign in first."))).toBe("signin");
    expect(nasErrorCode(Object.assign(new Error("x"), { code: "unreachable" }))).toBe("unreachable");
    expect(nasErrorCode(Object.assign(new Error("x"), { code: "EPIPE" }))).toBe("failed");
    expect(nasErrorCode(new TypeError("Failed to fetch"))).toBe("failed");
    expect(nasErrorCode(null)).toBe("failed");
  });
});
