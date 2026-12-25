import type { CollectionMe } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { ACTIVE_CARDS } from "../../components/cards/catalog";
import type { ViewItem } from "./collection-model";
import { cardTip, detailTip, howFor, itemTip } from "./item-how";

const context: CollectionMe["context"] = {
  level: 12,
  cards_owned: 30,
  trophy_place: null,
  season_rank: null,
  badges: ["beres"],
  seasons: [],
  pack_items: ["hat:bowler", "border:neon-tube"],
  best_streak: 9,
  active_days: 20,
  games_won: 0,
  perfect_games: 0,
  packs_opened: 2,
  coins_spent: 0,
  cards_in: {},
};
const how = howFor({ context, achievements: [{ code: "beres", name: "Beres" }] as CollectionMe["achievements"] });
const item = (over: Partial<ViewItem>): ViewItem => ({
  id: "hat:bowler",
  name: "Hat: Bowler",
  rarity: "rare",
  owned: true,
  equipped: false,
  rules: [],
  requirement: "Level 20 or 25 coins",
  seasons: [],
  grandfathered: false,
  animated: false,
  unlocked_at: "2026-12-20T03:00:00.000Z",
  ...over,
});

describe("how a tile's item was got", () => {
  test("locked: every way to get it, in the server's words", () => {
    expect(itemTip(item({ owned: false, unlocked_at: null }), how)).toEqual({
      name: "Hat: Bowler",
      rarity: "Rare",
      how: "How to get it: Level 20 or 25 coins",
    });
  });
  test("owned: the way that opened it and the day", () => {
    const pack = { kind: "pack", pack: "wardrobe", item: "hat:bowler" } as const;
    const shop = { kind: "shop", item: "hat:bowler", price: 25 } as const;
    expect(how(item({ rules: [{ kind: "level", level: 5 }, pack, shop] }))).toBe(
      "From the Wardrobe pack or the shop · 20 Dec 2026",
    );
    expect(how(item({ rules: [{ kind: "level", level: 20 }, shop] }))).toBe("Bought in the shop · 20 Dec 2026");
    expect(how(item({ rules: [{ kind: "level", level: 5 }] }))).toBe("Reached level 5 · 20 Dec 2026");
    expect(how(item({ rules: [{ kind: "achievement", code: "beres" }] }))).toBe("Achievement: Beres · 20 Dec 2026");
  });
  test("free, kept from before, and a season's prize", () => {
    expect(how(item({ rules: [{ kind: "always" }], unlocked_at: null }))).toBe("Free for everyone");
    expect(how(item({ rules: [{ kind: "level", level: 30 }], grandfathered: true, unlocked_at: null }))).toBe(
      "Kept from before",
    );
    const seasons = [{ season: "2026-Q3", label: "2026-Q3 Top 10" }];
    expect(how(item({ rules: [{ kind: "season_rank", rank: 10 }], seasons, unlocked_at: null }))).toBe(
      "Won in 2026-Q3 Top 10",
    );
  });
  test("awards and cards", () => {
    const award = { title: "Beres", subject: { kind: "medal", code: "beres" }, how: "Close 20 items." } as const;
    expect(detailTip({ ...award, owned: true, unlockedAt: "2026-11-03T03:00:00Z" }).how).toBe(
      "Close 20 items · 3 Nov 2026",
    );
    expect(detailTip({ ...award, owned: false }).how).toBe("How to get it: Close 20 items.");
    const card = ACTIVE_CARDS.find((c) => c.collection === "flanges")!;
    expect(cardTip(card, null)).toMatchObject({
      name: card.name,
      how: "How to get it: a Flanges pack or a Mixed pack",
    });
    expect(cardTip(card, { count: 2, first_at: "2026-12-01T03:00:00Z" }).how).toBe(
      "From card packs, 2 copies · 1 Dec 2026",
    );
  });
});
