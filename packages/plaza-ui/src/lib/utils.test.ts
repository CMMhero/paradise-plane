import { describe, expect, test } from "vite-plus/test";
import { cn } from "./utils";

describe("cn with Space's theme", () => {
  test.each([
    ["text-12", "text-secondary"],
    ["text-14", "text-primary"],
    ["text-11", "text-accent-primary"],
    ["text-32", "text-on-color"],
  ])("a %s size and a %s colour both survive", (size, colour) => {
    expect(cn(size, colour)).toBe(`${size} ${colour}`);
    expect(cn(colour, size)).toBe(`${colour} ${size}`);
  });

  test("a later size replaces an earlier size", () => {
    expect(cn("text-12 text-secondary", "text-14")).toBe("text-secondary text-14");
  });

  test("a later colour replaces an earlier colour", () => {
    expect(cn("text-12 text-secondary", "text-primary")).toBe("text-12 text-primary");
  });

  test("weights and shadows from Space's theme merge within their own group", () => {
    expect(cn("font-regular", "font-heavy")).toBe("font-heavy");
    expect(cn("font-medium", "font-heavy")).toBe("font-heavy");
    expect(cn("shadow-raised-100", "shadow-overlay-100")).toBe("shadow-overlay-100");
    expect(cn("shadow-raised-100", "shadow-sm")).toBe("shadow-sm");
    expect(cn("font-heavy text-primary", "font-regular")).toBe("text-primary font-regular");
  });

  test("a size does not clobber unrelated colour or border utilities", () => {
    expect(cn("border-subtle text-12 bg-layer-1")).toBe("border-subtle text-12 bg-layer-1");
  });
});
