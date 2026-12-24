import { SERIES_1 } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { cardRows, searchRows, sortRows } from "./held-card-list";

const own = (card: (typeof SERIES_1)[number], finish: string, first_at = "2026-12-01T00:00:00Z", count = 1) => ({
  card_id: card.id,
  finish,
  count,
  first_at,
});
const byRarity = (rarity: string) => SERIES_1.filter((card) => card.rarity === rarity);

describe("the card list", () => {
  const common = byRarity("common");
  const rare = byRarity("rare");
  const legendary = byRarity("legendary");
  const owned = [
    own(common[0]!, "standard", "2026-12-20T00:00:00Z"),
    own(rare[0]!, "foil", "2026-12-10T00:00:00Z", 3),
    own(rare[0]!, "holo", "2026-12-11T00:00:00Z"),
    own(legendary[0]!, "standard", "2026-12-01T00:00:00Z"),
    own(common[1]!, "standard", "2026-12-15T00:00:00Z"),
  ];

  test("one row per owned print; a retired card or an unknown finish is left out", () => {
    const rows = cardRows([
      ...owned,
      { card_id: "retired", finish: "standard", count: 1, first_at: "" },
      own(common[2]!, "mirror"),
    ]);
    expect(rows).toHaveLength(owned.length);
    expect(rows[1]).toMatchObject({ key: `${rare[0]!.id}:foil`, count: 3 });
  });

  test("rarity sort puts the rarest first, a better finish before a plainer one, then names", () => {
    const sorted = sortRows(cardRows(owned), "rarity");
    expect(sorted[0]!.card.rarity).toBe("legendary");
    expect(sorted[1]!.finish).toBe("holo");
    expect(sorted[2]!.finish).toBe("foil");
    expect(sorted.slice(3).map((r) => r.card.rarity)).toEqual(["common", "common"]);
  });

  test("name and newest sorts, without changing the list they were given", () => {
    const rows = cardRows(owned);
    const names = sortRows(rows, "name").map((r) => r.card.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(sortRows(rows, "newest")[0]!.card.id).toBe(common[0]!.id);
    expect(rows[0]!.card.id).toBe(common[0]!.id);
  });

  test("a search matches the name, rarity, finish and collection, every word", () => {
    const rows = cardRows(owned);
    expect(searchRows(rows, "")).toHaveLength(5);
    expect(searchRows(rows, "legendary")).toHaveLength(1);
    expect(searchRows(rows, "FOIL")).toHaveLength(1);
    expect(searchRows(rows, `${rare[0]!.name.split(" ")[0]} holo`.toLowerCase())).toHaveLength(1);
    expect(searchRows(rows, "zzzz")).toHaveLength(0);
  });

  test("stays quick over a book of hundreds", () => {
    const rows = cardRows(SERIES_1.flatMap((card) => ["standard", "foil", "holo"].map((f) => own(card, f))));
    expect(rows.length).toBeGreaterThan(300);
    const started = performance.now();
    for (let i = 0; i < 20; i++) sortRows(searchRows(rows, "steel"), "rarity");
    expect(performance.now() - started).toBeLessThan(500);
  });
});
