import { ITEM_PACK_KINDS, PACK_CATEGORIES, packPool, RARITIES } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { COVER_CARDS, COVER_ITEMS, coverCards, shortName, shortSize } from "./pack-cover";
import { ItemPackMini, PackMini } from "./pack-face";

describe("what is on the cover is what is in the pack", () => {
  test("each category shows three different cards of its own, none above legendary", () => {
    expect(Object.keys(COVER_CARDS).sort()).toEqual(PACK_CATEGORIES.map((c) => c.id).sort());
    for (const { id } of PACK_CATEGORIES) {
      const cards = coverCards(id);
      expect(new Set(cards.map((card) => card.art)).size, id).toBe(3);
      for (const card of cards) {
        expect(card.collection, card.id).toBe(id);
        expect(RARITIES.indexOf(card.rarity), card.id).toBeLessThanOrEqual(RARITIES.indexOf("legendary"));
      }
    }
  });
  test("a mixed pack shows a mix, the God Pack only what it can hold (epic or better)", () => {
    expect(new Set(coverCards(null).map((card) => card.collection)).size).toBe(3);
    for (const card of coverCards(null, "god"))
      expect(RARITIES.indexOf(card.rarity), card.id).toBeGreaterThanOrEqual(RARITIES.indexOf("epic"));
  });
  test("an item pack shows only things from its own set", () => {
    for (const kind of ITEM_PACK_KINDS) {
      const pool = new Set(packPool(kind).map((item) => item.key));
      expect(COVER_ITEMS[kind].filter((key) => !pool.has(key))).toEqual([]);
    }
  });
  test("names stay readable at 48px: two lines at most, 9px or bigger", () => {
    for (const { id, name } of PACK_CATEGORIES) {
      const lines = shortName(name, id);
      expect(lines.length, name).toBeLessThanOrEqual(2);
      expect(shortSize(lines) * 0.48, name).toBeGreaterThanOrEqual(8.95);
    }
  });
  test("a small pack loads the small pictures, lazily; an item pack is drawn by the app", () => {
    const html = renderToStaticMarkup(<PackMini kind="deluxe" category="valves" />);
    expect(html.match(/public\/cards\/thumb\//g)).toHaveLength(3);
    expect(html).not.toContain("public/cards/art/");
    expect(html.match(/loading="lazy"/g)).toHaveLength(3);
    expect(html).toContain("L · 12 cards");
    const items = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <ItemPackMini kind="gadget" />
      </QueryClientProvider>,
    );
    expect(items).toContain('data-item-art="toy-robot"');
    expect(items).toContain('data-item-art="lava-lamp"');
  });
});
