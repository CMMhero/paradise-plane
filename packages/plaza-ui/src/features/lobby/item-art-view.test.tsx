import { INVENTORY_ITEMS } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { ItemArt } from "./item-art-view";
import { showcaseMark } from "./showcase-marks";

describe("ItemArt", () => {
  test("draws every item on a canvas of its own size, never as an emoji", () => {
    for (const item of INVENTORY_ITEMS) {
      const html = renderToStaticMarkup(<ItemArt id={item.id} size={40} />);
      expect(html).toContain(`data-item-art="${item.id}"`);
      expect(html).toContain("<canvas");
      expect(html).not.toContain(item.emoji);
    }
  });

  test("an id this build does not know is a plain parcel", () => {
    const html = renderToStaticMarkup(<ItemArt id="hoverboard" size={24} />);
    expect(html).toContain('data-item-art="unknown"');
    expect(html).toContain("<svg");
  });
});

test("a showcase item is the thing, its medal, its cup, or an emblem", () => {
  const mark = (kind: string, ref: string, tone = "gold") => showcaseMark({ kind, ref, tone } as never);
  expect(mark("item", "rubber-duck")).toEqual({ kind: "item", id: "rubber-duck" });
  expect(mark("achievement", "beres:80")).toEqual({ kind: "medal", code: "beres" });
  expect(mark("badge", "crown_week")).toEqual({ kind: "medal", code: "crown_week" });
  expect(mark("trophy", "trophy_season:2026-Q4", "silver")).toEqual({ kind: "trophy", tone: "silver" });
  expect(mark("trophy", "trophy_division_season:2026-Q4")).toEqual({ kind: "trophy", tone: "division" });
  expect(mark("border", "gold-ring").kind).toBe("emblem");
});
