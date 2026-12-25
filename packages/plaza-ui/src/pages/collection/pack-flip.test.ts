import { describe, expect, test } from "vite-plus/test";
import { ENTRANCE } from "./pack-flow";
import { FLIP_AFTER_MS } from "./pack-opening";

describe("cards arrive face down", () => {
  test("commons turn over after a beat, rarer cards at the stage's peak, never slower for a lower rarity", () => {
    expect(FLIP_AFTER_MS("common")).toBeLessThan(FLIP_AFTER_MS("uncommon"));
    expect(FLIP_AFTER_MS("uncommon")).toBeLessThan(FLIP_AFTER_MS("rare"));
    for (const [rarity, spec] of Object.entries(ENTRANCE)) expect(FLIP_AFTER_MS(rarity as never)).toBe(spec![1]);
    const order = ["common", "uncommon", "rare", "epic", "legendary", "mythic", "exotic", "class2500"] as const;
    for (let i = 1; i < order.length; i++)
      expect(FLIP_AFTER_MS(order[i]!)).toBeGreaterThanOrEqual(FLIP_AFTER_MS(order[i - 1]!));
  });
});

/**
 * `filter` or `opacity` on the element that holds the two faces makes the browser flatten its 3D: the back is dropped
 * and the face shows, mirrored, before the turn. The glow of a rare card belongs on the back itself.
 */
test("nothing flattens the two sides of a face-down card", async () => {
  const { readFile } = await import("node:fs/promises");
  const css = (
    await Promise.all(
      ["./pack-stage.css", "./item-packs.css", "../../components/cards/tcg-card.css"].map((file) =>
        readFile(new URL(file, import.meta.url), "utf8"),
      ),
    )
  )
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const holds3d = /\.(tcg-flip|tcg-tilt|ipk-flipper|ipk-down)(\.[\w-]+|\[[^\]]*\])*$/;
  const flattening = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors = "", body = ""]) => {
    if (!selectors.split(",").some((selector) => holds3d.test(selector.trim()) && !selector.includes(".tcg-pack")))
      return [];
    const frames = [...body.matchAll(/tcg-[\w]+|ipk-[\w]+/g)].map(
      ([name]) => css.match(new RegExp(`@keyframes ${name}\\s*\\{(?:[^{}]*\\{[^{}]*\\})*\\s*\\}`))?.[0] ?? "",
    );
    return /\b(filter|opacity)\s*:/.test([body, ...frames].join("\n")) ? [selectors.trim()] : [];
  });
  expect(flattening).toEqual([]);
});

describe("the pack front", () => {
  test("the name keeps its full size when short and shrinks to fit a long category on one line", async () => {
    const { packNameSize } = await import("./pack-opening");
    expect(packNameSize("DELUXE")).toBe(16);
    for (const name of ["SEALING & BOLTING", "YARD & LOGISTICS", "OFFICE & SAFETY"]) {
      const size = packNameSize(name);
      expect(size).toBeLessThan(16);
      // About half an em per condensed letter: the line stays inside 88% of the wrapper.
      expect(size * name.length * 0.52).toBeLessThanOrEqual(88.5);
    }
  });
});

describe("item packs share the mini pack", () => {
  test("each kind draws the booster with its own things, name and item count, no emoji", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { ItemPackMini } = await import("./pack-face");
    const html = renderToStaticMarkup(createElement(ItemPackMini, { kind: "wardrobe" }));
    expect(html).toContain('class="tcg-root pk-mini"');
    expect(html).toContain('data-kind="wardrobe"');
    expect(html).toContain("WARDROBE");
    expect(html).toContain("3 items");
    expect(html).toContain('data-cover-scene="wardrobe"');
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
