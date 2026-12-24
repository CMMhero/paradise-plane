import { SERIES } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import type { CardDef, Finish } from "../../components/cards/card-model";
import type { OwnedCard } from "../../lib/cards-api";
import { bookSlots, type BookSlot } from "./book-slots";
import {
  activeFilterCount,
  cardFilterFromParams,
  cardFilterFromStored,
  cardFilterToSearch,
  countLine,
  DEFAULT_CARD_FILTER,
  filterSlots,
  isFiltering,
  type CardFilter,
  type FilterContext,
} from "./book-filter";
import { browserStorage, readStored, writeStored } from "./filter-state";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const ctx: FilterContext = {
  now: NOW,
  collections: [
    { id: "valves", name: "Valves" },
    { id: "office", name: "Office & Safety" },
    { id: "stationery", name: "Stationery" },
  ],
};
const mk = (
  id: string,
  no: number,
  name: string,
  collection: CardDef["collection"],
  rarity: CardDef["rarity"],
  extra: Partial<CardDef> = {},
): CardDef => ({
  id,
  no,
  collection,
  name,
  rarity,
  material: "A234 WPB",
  stat: { label: "CL", value: "150#" },
  typeLine: `Fitting · ${name}`,
  moves: [
    { icon: "▲", name: "Shut-Off", text: "x", value: 1 },
    { icon: "↻", name: "Turn", text: "y", value: 2 },
  ],
  flavor: "f",
  art: "a.webp",
  ...extra,
});
const cards: CardDef[] = [
  mk("S1-001", 1, "Gate Valve", "valves", "legendary"),
  mk("S1-002", 2, "Ball Valve", "valves", "common"),
  mk("S1-003", 3, "Café Mug", "office", "uncommon", { typeLine: "Break room · ceramic", material: "Ceramic" }),
  mk("S1-004", 4, "Hard Hat", "office", "rare"),
  mk("S2-001", 1, "Stapler", "stationery", "epic", { typeLine: "Desk tool · metal" }),
  mk("S2-002", 2, "Pencil", "stationery", "mythic"),
];
const own = (id: string, finish: Finish, count: number, first: string): OwnedCard => ({
  card_id: id,
  finish,
  count,
  first_at: first,
  serials: [],
  editions: [],
});
const owned: OwnedCard[] = [
  own("S1-001", "standard", 1, day(30)),
  own("S1-001", "holo", 2, day(2)),
  own("S1-003", "standard", 3, day(1)),
  own("S2-001", "foil", 1, day(10)),
  own("S2-002", "rainbow", 1, day(0.5)),
];
const slots: BookSlot[] = bookSlots(cards, owned, { allFinishes: false });
const ids = (f: Partial<CardFilter>, from: readonly BookSlot[] = slots) =>
  filterSlots(from, { ...DEFAULT_CARD_FILTER, ...f }, ctx).slots.map((s) => `${s.card.id}:${s.finish}`);

describe("filterSlots", () => {
  test("no filter keeps every pocket in number order and counts them", () => {
    const result = filterSlots(slots, DEFAULT_CARD_FILTER, ctx);
    expect(result.shown).toBe(result.total);
    expect(result.slots.map((s) => s.card.id)).toEqual(result.slots.map((s) => s.card.id).sort());
    expect(countLine(result)).toBe(`Showing ${slots.length} of ${slots.length}, 5 owned`);
    expect(isFiltering(DEFAULT_CARD_FILTER)).toBe(false);
  });

  test("owned and not owned", () => {
    expect(ids({ owned: "owned" })).toHaveLength(5);
    expect(ids({ owned: "owned" }).every((id) => owned.some((o) => id === `${o.card_id}:${o.finish}`))).toBe(true);
    const missing = ids({ owned: "missing" });
    expect(missing).toEqual(["S1-002:standard", "S1-004:standard", "S2-001:standard"]);
  });

  test("rarity is multi-select", () => {
    expect(new Set(ids({ rarity: ["legendary"] }).map((s) => s.split(":")[0]))).toEqual(new Set(["S1-001"]));
    expect(new Set(ids({ rarity: ["legendary", "mythic"] }).map((s) => s.split(":")[0]))).toEqual(
      new Set(["S1-001", "S2-002"]),
    );
  });

  test("finish filter", () => {
    expect(ids({ finish: ["holo"] })).toEqual(["S1-001:holo"]);
    expect(ids({ finish: ["foil", "rainbow"] })).toEqual(["S2-001:foil", "S2-002:rainbow"]);
  });

  test("collection", () => {
    expect(new Set(ids({ collection: ["office"] }).map((s) => s.split(":")[0]))).toEqual(new Set(["S1-003", "S1-004"]));
  });

  test("an old link or saved filter that names a series is read as no filter", () => {
    expect(cardFilterFromParams(new URLSearchParams("series=s2"))).toEqual(DEFAULT_CARD_FILTER);
    expect(cardFilterFromStored({ ...DEFAULT_CARD_FILTER, series: ["s2"] })).toEqual(DEFAULT_CARD_FILTER);
    expect(cardFilterToSearch(DEFAULT_CARD_FILTER, new URLSearchParams("series=s2&tab=cards")).toString()).toBe(
      "tab=cards",
    );
  });

  test("duplicates are pockets held twice or more", () => {
    expect(ids({ duplicates: true })).toEqual(["S1-001:holo", "S1-003:standard"]);
  });

  test("new means first found in the last week", () => {
    expect(ids({ fresh: true })).toEqual(["S1-001:holo", "S1-003:standard", "S2-002:rainbow"]);
  });

  test("search ignores case and diacritics and matches name, type line, collection, material and rarity", () => {
    expect(ids({ q: "cafe" })).toEqual(["S1-003:standard"]);
    expect(ids({ q: "CAFÉ" })).toEqual(["S1-003:standard"]);
    expect(ids({ q: "gate" })).toContain("S1-001:standard");
    expect(ids({ q: "break room" })).toEqual(["S1-003:standard"]);
    expect(new Set(ids({ q: "stationery" }).map((s) => s.split(":")[0]))).toEqual(new Set(["S2-001", "S2-002"]));
    expect(ids({ q: "ceramic" })).toEqual(["S1-003:standard"]);
    expect(ids({ q: "mythic" })).toEqual(["S2-002:rainbow"]);
    expect(ids({ q: "valves holo" })).toEqual(["S1-001:holo"]);
    expect(ids({ q: "  " })).toHaveLength(slots.length);
    expect(ids({ q: "zzz" })).toEqual([]);
  });

  test("every sort", () => {
    const all = (sort: CardFilter["sort"]) => ids({ sort }).map((s) => s.split(":")[0]);
    expect(all("name")[0]).toBe("S1-002"); // Ball Valve
    expect([...new Set(all("rarity"))].slice(0, 2)).toEqual(["S2-002", "S1-001"]); // mythic, legendary
    expect(all("rarity-number")[0]).toBe("S2-002");
    expect(ids({ sort: "recent" })[0]).toBe("S2-002:rainbow");
    expect(ids({ sort: "recent" }).slice(-3)).toEqual(["S1-002:standard", "S1-004:standard", "S2-001:standard"]); // never found last
    // rarity then number breaks ties by number, rarity alone by name
    const tied = [mk("S1-010", 10, "Zed", "valves", "common"), mk("S1-011", 11, "Abe", "valves", "common")];
    const t = bookSlots(tied, [], {});
    expect(ids({ sort: "rarity" }, t)).toEqual(["S1-011:standard", "S1-010:standard"]);
    expect(ids({ sort: "rarity-number" }, t)).toEqual(["S1-010:standard", "S1-011:standard"]);
  });

  test("filters combine with AND", () => {
    expect(ids({ owned: "owned", rarity: ["legendary"], finish: ["holo"], duplicates: true })).toEqual(["S1-001:holo"]);
    expect(ids({ owned: "missing", rarity: ["legendary"] })).toEqual([]);
    expect(ids({ collection: ["office"], owned: "owned", q: "cafe", fresh: true })).toEqual(["S1-003:standard"]);
    expect(ids({ rarity: ["epic"], owned: "owned", sort: "name" })).toEqual(["S2-001:foil"]);
  });

  test("does not mutate its input", () => {
    const before = slots.map((s) => s.key);
    filterSlots(slots, { ...DEFAULT_CARD_FILTER, sort: "name" }, ctx);
    expect(slots.map((s) => s.key)).toEqual(before);
  });

  test("the whole catalog, 570+ cards, filters in one pass", () => {
    const every = SERIES.flatMap((s) => s.cards);
    const big = bookSlots(every, [], { allFinishes: true });
    expect(big.length).toBeGreaterThan(2000);
    const started = performance.now();
    const result = filterSlots(
      big,
      { ...DEFAULT_CARD_FILTER, q: "valve", rarity: ["rare", "epic"], sort: "name" },
      {
        now: NOW,
        collections: SERIES.flatMap((s) => s.collections),
      },
    );
    expect(result.shown).toBeGreaterThan(0);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("filter badge", () => {
  test("counts each active filter once; a non-default sort counts too", () => {
    expect(activeFilterCount(DEFAULT_CARD_FILTER)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_CARD_FILTER, q: "x", rarity: ["rare", "epic"], owned: "owned" })).toBe(3);
    expect(activeFilterCount({ ...DEFAULT_CARD_FILTER, sort: "name", duplicates: true, fresh: true })).toBe(3);
    expect(isFiltering({ ...DEFAULT_CARD_FILTER, sort: "name" })).toBe(true);
  });
});

describe("url and storage round trip", () => {
  const full: CardFilter = {
    q: "gate valve",
    owned: "owned",
    rarity: ["epic", "legendary"],
    finish: ["holo", "special"],
    edition: ["first", "numbered"],
    collection: ["valves", "office"],
    duplicates: true,
    fresh: true,
    sort: "rarity-number",
  };

  test("filter -> query string -> filter", () => {
    const params = cardFilterToSearch(full);
    expect(params.get("owned")).toBe("1");
    expect(params.get("rarity")).toBe("epic,legendary");
    expect(cardFilterFromParams(new URLSearchParams(params.toString()))).toEqual(full);
  });

  test("the default filter writes nothing, and keeps unrelated params", () => {
    expect(cardFilterToSearch(DEFAULT_CARD_FILTER).toString()).toBe("");
    const merged = cardFilterToSearch(
      { ...DEFAULT_CARD_FILTER, owned: "missing" },
      new URLSearchParams("tab=cards&q=old&rarity=rare"),
    );
    expect(merged.get("tab")).toBe("cards");
    expect(merged.get("owned")).toBe("0");
    expect(merged.has("q")).toBe(false);
    expect(merged.has("rarity")).toBe(false);
  });

  test("garbage in the URL falls back to defaults", () => {
    const parsed = cardFilterFromParams(
      new URLSearchParams("rarity=epic,nope,epic&finish=shiny&sort=banana&owned=maybe&dup=2"),
    );
    expect(parsed.rarity).toEqual(["epic"]);
    expect(parsed.finish).toEqual([]);
    expect(parsed.sort).toBe("number");
    expect(parsed.owned).toBe("all");
    expect(parsed.duplicates).toBe(false);
  });

  test("filter -> localStorage -> filter, and a corrupt entry reads as the default", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    writeStored(storage, "cards", full);
    expect(cardFilterFromStored(readStored(storage, "cards"))).toEqual(full);
    writeStored(storage, "cards", null);
    expect(cardFilterFromStored(readStored(storage, "cards"))).toEqual(DEFAULT_CARD_FILTER);
    store.set("plaza.collection.filter.cards", "{not json");
    expect(cardFilterFromStored(readStored(storage, "cards"))).toEqual(DEFAULT_CARD_FILTER);
    store.set("plaza.collection.filter.cards", JSON.stringify({ rarity: "epic", sort: 4, finish: ["holo", 3] }));
    expect(cardFilterFromStored(readStored(storage, "cards")).finish).toEqual(["holo"]);
  });

  test("storage that throws or is missing never breaks anything", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {
        throw new Error("x");
      },
    };
    expect(readStored(broken, "cards")).toBeNull();
    expect(() => writeStored(broken, "cards", full)).not.toThrow();
    expect(() => writeStored(null, "cards", full)).not.toThrow();
    expect(readStored(null, "cards")).toBeNull();
    expect(browserStorage()).toBeNull(); // node: no localStorage
  });
});
