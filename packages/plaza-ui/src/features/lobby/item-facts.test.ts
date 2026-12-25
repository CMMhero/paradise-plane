import type { CollectionItem, CollectionMe } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { cardFacts, factsLine, gadgetFacts, partFacts, showcaseFacts, thingFacts } from "./item-facts";

const AT = "2026-12-12T03:00:00.000Z";
const row = (id: string, item: Partial<CollectionItem>) => ({
  id,
  name: id,
  rarity: "rare" as const,
  owned: true,
  equipped: false,
  rules: [],
  requirement: "",
  seasons: [],
  grandfathered: false,
  animated: false,
  ...item,
});
const me = (cosmetics: unknown[], border: unknown[] = []) =>
  ({
    context: {
      level: 12,
      cards_owned: 0,
      trophy_place: null,
      season_rank: null,
      badges: ["beres"],
      seasons: [],
      pack_items: ["hat:bowler"],
    },
    achievements: [{ code: "beres", name: "Beres", description: "Finish ten work items", unlocked_at: AT }],
    cosmetics,
    border,
    name_style: [],
    card_style: [],
    background: [],
  }) as unknown as CollectionMe;
const pack = { kind: "pack", pack: "wardrobe", item: "hat:bowler" } as const;
const shop = { kind: "shop", item: "hat:bowler", price: 20 } as const;

test("a locked part says how to unlock it, a free one is yours from the start, and an unknown one is just yours", () => {
  expect(partFacts(undefined, "hat", "crown", "To unlock: Level 22, or 50 coins").how).toBe(
    "To unlock: Level 22, or 50 coins.",
  );
  expect(partFacts(undefined, "hat", "none", null)).toMatchObject({ rarity: null, how: "Yours from the start." });
  expect(partFacts(undefined, "hat", "crown", null)).toMatchObject({ name: "Crown hat", how: "Yours." });
  expect(partFacts(undefined, "hat", "crown", null, true).how).toContain("Kept from before");
});

test("an owned part says which way it came and when", () => {
  const level = { kind: "level", level: 12 } as const;
  const of = (item: Partial<CollectionItem>) => partFacts(me([row("hat:crown", item)]), "hat", "crown", null).how;
  expect(of({ rules: [level], got: level, unlocked_at: AT })).toBe("Unlocked at level 12 on 12 Dec 2026.");
  expect(of({ rules: [pack, shop], got: { ...pack, pack: "surprise" } as never, unlocked_at: AT })).toMatch(
    /^Found in the .+ on 12 Dec 2026\.$/,
  );
  expect(of({ rules: [pack, shop], got: shop, unlocked_at: AT })).toBe("Bought in the item shop on 12 Dec 2026.");
  // An older server does not say which of the two it was.
  expect(of({ rules: [pack, shop], unlocked_at: AT })).toBe("Yours since 12 Dec 2026.");
  expect(of({ rules: [pack, shop] })).toBe("Yours.");
  // The only way that is open needs no telling.
  expect(
    of({
      rules: [
        { kind: "achievement", code: "beres" },
        { kind: "level", level: 40 },
      ],
    }),
  ).toBe("From the Beres achievement.");
});

test("borders, gadgets, cards and showcase things", () => {
  const def = { name: "Vines", rarity: "rare" as const };
  expect(thingFacts(me([]), "border:vines", def, "To unlock: 20 coins").how).toBe("To unlock: 20 coins.");
  const seven = { kind: "level", level: 7 } as const;
  expect(thingFacts(me([], [row("vines", { rules: [seven] })]), "border:vines", def, null).how).toBe(
    "Unlocked at level 7.",
  );
  const duck = { id: "duck", name: "Rubber duck", rarity: "rare" as const };
  expect(gadgetFacts(undefined, duck, { source: "starter", granted_at: AT }).how).toBe("Yours from the start.");
  expect(gadgetFacts(undefined, duck, { source: "level", granted_at: AT }).how).toBe("Yours since 12 Dec 2026.");
  expect(gadgetFacts(undefined, duck, undefined, "Level 6").how).toBe("To unlock: Level 6.");
  // Given once and kept: it is not locked again.
  const kept = row("gadget:duck", { rules: [{ kind: "season", season: "christmas" }], grandfathered: true });
  expect(gadgetFacts(me([kept]), duck, { source: "season", granted_at: AT }).how).not.toContain("Locked again");
  expect(factsLine(cardFacts({ name: "Forklift", rarity: "epic" }, "Holo", AT))).toBe(
    "Forklift, holo, epic. In your card book since 12 Dec 2026.",
  );
  const badge = { kind: "achievement", ref: "beres:40", label: "Beres", tone: "bronze", detail: "Bronze tier" };
  expect(showcaseFacts(me([]), badge as never).how).toBe("Finish ten work items. First earned on 12 Dec 2026.");
});
