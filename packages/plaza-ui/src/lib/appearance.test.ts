import { Window } from "happy-dom";
import { describe, expect, test } from "vite-plus/test";
import { applyAppearance, readAppearance } from "./appearance";

const root = () => new Window().document.documentElement as unknown as HTMLElement;

describe("appearance on <html>", () => {
  test("reads Space's attributes into a snapshot, with dark-contrast as dark", () => {
    const el = root();
    el.setAttribute("data-theme", "dark-contrast");
    el.setAttribute("data-skema", "kustom");
    el.setAttribute("data-font", "sora");
    el.setAttribute("data-sudut", "tajam");
    el.style.setProperty("--rona", "120");
    expect(readAppearance(el)).toEqual({ tema: "dark", skema: "kustom", rona: 120, font: "sora", sudut: "tajam" });
  });

  test("a page with no preferences reads as null", () => {
    expect(readAppearance(root())).toBeNull();
  });

  test("applies a snapshot as the attributes Space writes, and undoes it", () => {
    const el = root();
    el.setAttribute("data-theme", "light");
    const undo = applyAppearance({ tema: "dark", skema: "kustom", rona: 200, font: "inter", pola: "titik" }, el);
    expect(el.getAttribute("data-theme")).toBe("dark");
    expect(el.getAttribute("data-skema")).toBe("kustom");
    expect(el.getAttribute("data-font")).toBe("inter");
    expect(el.getAttribute("data-pola")).toBe("titik");
    expect(el.getAttribute("data-sudut")).toBeNull();
    expect(el.style.getPropertyValue("--rona")).toBe("200");
    expect(el.style.getPropertyValue("--rona-l")).toBe("0.47");
    undo();
    expect(el.getAttribute("data-theme")).toBe("light");
    expect(el.getAttribute("data-skema")).toBeNull();
    expect(el.style.getPropertyValue("--rona")).toBe("");
  });

  test("a snapshot is whitelisted again on the way in: junk attributes never reach the page", () => {
    const el = root();
    applyAppearance({ skema: "javascript:1", font: "inter" } as never, el);
    expect(el.getAttribute("data-skema")).toBeNull();
    expect(el.getAttribute("data-font")).toBe("inter");
  });

  test("no snapshot leaves the page's own look alone", () => {
    const el = root();
    el.setAttribute("data-theme", "dark");
    applyAppearance(null, el);
    expect(el.getAttribute("data-theme")).toBe("dark");
  });
});
