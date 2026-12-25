import type { Achievement } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  achievementMeta,
  activeItemCount,
  DEFAULT_ITEM_FILTER,
  filterItems,
  itemFilterFromParams,
  itemFilterFromStored,
  itemFilterToSearch,
  viewItemMeta,
  type ItemFilter,
} from "./item-filter";
import type { ViewItem } from "./collection-model";

const it = (
  id: string,
  name: string,
  rarity: ViewItem["rarity"],
  owned: boolean,
  over: Partial<ViewItem> = {},
): ViewItem => ({
  id,
  name,
  rarity,
  owned,
  equipped: false,
  rules: [],
  requirement: "Level 12",
  seasons: [],
  grandfathered: false,
  animated: false,
  ...over,
});
const items = [
  it("a", "Shimmer", "rare", true, { field: "hair" }),
  it("b", "Éclat", "epic", false, { field: "hat", requirement: "Collect 20 cards" }),
  it("c", "Plain", "common", true, { field: "hat", animated: true }),
];
const run = (f: Partial<ItemFilter>) => filterItems(items, viewItemMeta, { ...DEFAULT_ITEM_FILTER, ...f });

describe("filterItems", () => {
  test("default keeps the section's order", () => {
    expect(run({}).items.map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
  test("unlocked only, and not owned", () => {
    expect(run({ owned: "owned" }).items.map((i) => i.id)).toEqual(["a", "c"]);
    expect(run({ owned: "missing" }).items.map((i) => i.id)).toEqual(["b"]);
  });
  test("rarity, category, search (diacritics and requirement text)", () => {
    expect(run({ rarity: ["rare", "epic"] }).items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(run({ category: ["hat"] }).items.map((i) => i.id)).toEqual(["b", "c"]);
    expect(run({ q: "eclat" }).items.map((i) => i.id)).toEqual(["b"]);
    expect(run({ q: "collect 20" }).items.map((i) => i.id)).toEqual(["b"]);
    expect(run({ q: "animated" }).items.map((i) => i.id)).toEqual(["c"]);
    expect(run({ q: "epic" }).items.map((i) => i.id)).toEqual(["b"]);
  });
  test("recently unlocked: newest first, owned without a date next, locked last", () => {
    const dated = [
      it("old", "Old", "rare", true, { unlocked_at: "2026-01-05T00:00:00Z" }),
      it("none", "No date", "rare", true, { unlocked_at: null }),
      it("locked", "Locked", "rare", false, { unlocked_at: "2026-12-01T00:00:00Z" }),
      it("new", "New", "rare", true, { unlocked_at: "2026-11-30T00:00:00Z" }),
    ];
    const sorted = filterItems(dated, viewItemMeta, { ...DEFAULT_ITEM_FILTER, sort: "recent" });
    expect(sorted.items.map((i) => i.id)).toEqual(["new", "old", "none", "locked"]);
    const ach = (code: string, awarded: (string | null)[]): Achievement =>
      ({
        code,
        group: "work",
        name: code,
        emoji: "x",
        description: "",
        unit: "items",
        value: 0,
        tiers: awarded.map((at, i) => ({ tier: [40, 80, 160][i], threshold: 1, awarded_at: at, held_by: 0 })),
        hidden: false,
      }) as Achievement;
    const meta = achievementMeta((a) => a.tiers.some((t) => t.awarded_at !== null));
    const list = [
      ach("a", ["2026-02-01T00:00:00Z", "2026-09-01T00:00:00Z"]),
      ach("b", ["2026-05-01T00:00:00Z"]),
      ach("c", [null]),
    ];
    expect(filterItems(list, meta, { ...DEFAULT_ITEM_FILTER, sort: "recent" }).items.map((a) => a.code)).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(itemFilterFromParams(new URLSearchParams("sort=recent")).sort).toBe("recent");
  });
  test("sorts, ties keep the original order", () => {
    expect(run({ sort: "name" }).items.map((i) => i.id)).toEqual(["b", "c", "a"]);
    expect(run({ sort: "rarity" }).items.map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(run({ sort: "owned" }).items.map((i) => i.id)).toEqual(["a", "c", "b"]);
  });
  test("counts", () => {
    const r = run({ owned: "owned" });
    expect([r.shown, r.total, r.owned]).toEqual([2, 3, 2]);
    expect(activeItemCount({ ...DEFAULT_ITEM_FILTER, q: "x", rarity: ["rare"], sort: "name" })).toBe(3);
  });
  test("a filter on rarity drops items that have none (achievements)", () => {
    const a = (code: string, group: Achievement["group"], awarded: boolean[]): Achievement => ({
      code,
      group,
      name: code,
      emoji: "x",
      description: "Do things",
      unit: "items",
      value: 1,
      tiers: awarded.map((w, i) => ({
        tier: i + 1,
        threshold: 10 * (i + 1),
        awarded_at: w ? "2026-01-01T00:00:00Z" : null,
      })) as Achievement["tiers"],
      hidden: false,
    });
    const list = [
      a("one", "work", [true, false, false]),
      a("two", "work", [true, true, false]),
      a("three", "work", [false]),
    ];
    const meta = achievementMeta((x) => x.tiers.some((t) => t.awarded_at !== null));
    expect(filterItems(list, meta, { ...DEFAULT_ITEM_FILTER, rarity: ["rare"] }).items).toEqual([]);
    expect(filterItems(list, meta, { ...DEFAULT_ITEM_FILTER, owned: "owned" }).items.map((x) => x.code)).toEqual([
      "one",
      "two",
    ]);
    expect(filterItems(list, meta, { ...DEFAULT_ITEM_FILTER, tier: ["2"] }).items.map((x) => x.code)).toEqual(["two"]);
  });
});

describe("item filter state", () => {
  const f: ItemFilter = {
    q: "hat",
    owned: "owned",
    rarity: ["epic"],
    category: ["hat", "hair"],
    tier: ["1"],
    pinned: true,
    sort: "rarity",
  };
  test("url round trip", () => {
    expect(itemFilterFromParams(new URLSearchParams(itemFilterToSearch(f).toString()))).toEqual(f);
    expect(itemFilterToSearch(DEFAULT_ITEM_FILTER).toString()).toBe("");
  });
  test("storage read is defensive", () => {
    expect(itemFilterFromStored(JSON.parse(JSON.stringify(f)))).toEqual({ ...f, owned: "all" });
    expect(itemFilterFromStored(null)).toEqual(DEFAULT_ITEM_FILTER);
    expect(itemFilterFromStored({ sort: "zzz", owned: 9, rarity: ["nope"] })).toEqual(DEFAULT_ITEM_FILTER);
  });
  test("the retired badges category lands on earned achievements, from a link or from storage", () => {
    const earned = { ...DEFAULT_ITEM_FILTER, owned: "owned" as const };
    expect(itemFilterFromParams(new URLSearchParams("cat=badges"))).toEqual(earned);
    expect(itemFilterFromParams(new URLSearchParams("category=badges"))).toEqual(earned);
    expect(itemFilterFromParams(new URLSearchParams("cat=trophies,badges&owned=0"))).toEqual({
      ...DEFAULT_ITEM_FILTER,
      owned: "missing",
      category: ["trophies"],
    });
    expect(itemFilterFromStored({ category: ["badges"] })).toEqual(earned);
    // The long key is never written back: the next change clears it from the address.
    expect(itemFilterToSearch(earned, new URLSearchParams("category=badges&tab=awards")).toString()).toBe(
      "tab=awards&owned=1",
    );
  });
});

test("the page always opens on everything: a stored owned only choice does not hide the locked items", () => {
  expect(itemFilterFromStored({ owned: "owned", rarity: ["rare"] })).toMatchObject({ owned: "all", rarity: ["rare"] });
});
