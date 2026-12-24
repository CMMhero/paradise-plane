import { describe, expect, test } from "vite-plus/test";
import { filterCount, LOOK_RARITIES, NO_FILTER, passesFilter, rarityOfPart } from "./look-filter";
import { edit, redo, startHistory, undo } from "./look-history";
import { previewHeights, studioLayout } from "./look-layout";

describe("undo and redo", () => {
  test("steps back and forward, and a new edit drops what was undone", () => {
    let h = edit(edit(startHistory("a"), "b"), "c");
    h = undo(h);
    expect(h.now).toBe("b");
    h = undo(h);
    expect([h.now, undo(h).now]).toEqual(["a", "a"]);
    h = redo(h);
    expect(h.now).toBe("b");
    expect(redo(h).now).toBe("c");
    h = edit(h, "d");
    expect(redo(h).now).toBe("d");
    expect(undo(h).now).toBe("b");
  });

  test("a slider on the move is one step", () => {
    let h = edit(startHistory(0), 1, "hue", 1_000);
    h = edit(h, 2, "hue", 1_100);
    h = edit(h, 3, "hue", 1_200);
    expect(undo(h).now).toBe(0);
    // The same slider later, or another one, is a new step.
    expect(undo(edit(h, 4, "hue", 5_000)).now).toBe(3);
    expect(undo(edit(h, 4, "skin", 1_250)).now).toBe(3);
  });
});

describe("the part filter", () => {
  const part = (locked: boolean, worn = false) => ({ locked, worn, rarity: () => "epic" as const });
  test("owned, locked and rarity narrow the grid; what you wear always stays", () => {
    expect(passesFilter(part(true), NO_FILTER)).toBe(true);
    expect(passesFilter(part(true), { own: "owned", rarity: "any" })).toBe(false);
    expect(passesFilter(part(false), { own: "locked", rarity: "any" })).toBe(false);
    expect(passesFilter(part(true), { own: "locked", rarity: "epic" })).toBe(true);
    expect(passesFilter(part(true), { own: "all", rarity: "rare" })).toBe(false);
    expect(passesFilter(part(false, true), { own: "locked", rarity: "rare" })).toBe(true);
    expect(filterCount(NO_FILTER)).toBe(0);
    expect(filterCount({ own: "locked", rarity: "epic" })).toBe(2);
  });
  test("a part's rarity comes from what opens it", () => {
    expect(rarityOfPart("hat", "none")).toBe("common");
    expect(LOOK_RARITIES).toContain(rarityOfPart("hat", "crown"));
    expect(LOOK_RARITIES[0]).toBe("common");
  });
});

describe("the studio's layout", () => {
  test("upright stacks, sideways puts the preview beside the parts, a desktop adds the category list", () => {
    expect(studioLayout(360, 640)).toBe("stack");
    expect(studioLayout(480, 620)).toBe("stack");
    expect(studioLayout(490, 340)).toBe("side");
    expect(studioLayout(844, 340)).toBe("side");
    expect(studioLayout(768, 960)).toBe("side");
    expect(studioLayout(1280, 740)).toBe("wide");
  });
  test("on a phone the preview takes just under half of what the bars leave, and never goes away", () => {
    for (const height of [560, 640, 760]) {
      const { open, shut } = previewHeights(height);
      expect(open / height).toBeGreaterThan(0.4);
      expect(open / height).toBeLessThan(0.47);
      expect(shut).toBeGreaterThanOrEqual(150);
      expect(shut).toBeLessThan(open);
    }
    // With the keyboard up there is still a preview, and room for the results.
    const typing = previewHeights(330);
    expect(typing.shut).toBeGreaterThanOrEqual(88);
    expect(typing.open).toBeLessThan(140);
  });
});
