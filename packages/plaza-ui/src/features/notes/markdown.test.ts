import { describe, expect, test } from "vite-plus/test";
import { parseInline, parseMarkdown } from "./markdown";

describe("inline", () => {
  test("reads bold, italic, code and web links", () => {
    expect(parseInline("a **b** *c* `d` [e](https://x.test/p?q=1)")).toEqual([
      { type: "text", text: "a " },
      { type: "strong", children: [{ type: "text", text: "b" }] },
      { type: "text", text: " " },
      { type: "em", children: [{ type: "text", text: "c" }] },
      { type: "text", text: " " },
      { type: "code", text: "d" },
      { type: "text", text: " " },
      { type: "link", href: "https://x.test/p?q=1", children: [{ type: "text", text: "e" }] },
    ]);
  });

  test("keeps raw HTML as text", () => {
    expect(parseInline("<script>alert(1)</script> <img src=x onerror=y>")).toEqual([
      { type: "text", text: "<script>alert(1)</script> <img src=x onerror=y>" },
    ]);
  });

  test.each(["javascript:alert(1)", "data:text/html,x", "//evil.test", "/relative", "ftp://x.test"])(
    "does not link %s",
    (href) => {
      const nodes = parseInline(`[click](${href})`);
      expect(nodes.some((node) => node.type === "link")).toBe(false);
      expect(nodes).toEqual([{ type: "text", text: `[click](${href})` }]);
    },
  );

  test("leaves an unclosed marker alone", () => {
    expect(parseInline("2 * 3 and **open")).toEqual([{ type: "text", text: "2 * 3 and **open" }]);
  });
});

describe("blocks", () => {
  test("headings, paragraphs joined across lines, and lists", () => {
    expect(parseMarkdown("# Count\nrack A\nto F\n\n- one\n- two\n\n1. first\n2. second")).toEqual([
      { type: "heading", level: 1, children: [{ type: "text", text: "Count" }] },
      { type: "paragraph", children: [{ type: "text", text: "rack A to F" }] },
      { type: "list", ordered: false, items: [[{ type: "text", text: "one" }], [{ type: "text", text: "two" }]] },
      { type: "list", ordered: true, items: [[{ type: "text", text: "first" }], [{ type: "text", text: "second" }]] },
    ]);
  });

  test("fenced code is not read as Markdown", () => {
    expect(parseMarkdown("```\n# not a heading\n**x**\n```")).toEqual([
      { type: "code", text: "# not a heading\n**x**" },
    ]);
  });

  test("an empty note has no blocks", () => {
    expect(parseMarkdown("")).toEqual([]);
    expect(parseMarkdown("\n\n  \n")).toEqual([]);
  });
});
