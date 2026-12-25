import { ITEM_PACK_KINDS, PACK_ART, PACK_CATEGORIES, PACK_KINDS } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { coverName, PackCover } from "./pack-cover";
import { ItemPackMini, PackMini } from "./pack-face";

describe("pack covers", () => {
  test("every set, the Mixed pack, the God Pack and each item pack has a picture of its own", () => {
    const names = [...PACK_CATEGORIES.map((c) => c.id), "mixed", "god", ...ITEM_PACK_KINDS];
    expect(Object.keys(PACK_ART).sort()).toEqual(names.sort());
    const digests = Object.values(PACK_ART).flat();
    expect(new Set(digests).size).toBe(digests.length);
  });
  test("a set's pack wears the set's cover on every tier; without a set only the God Pack has its own", () => {
    for (const kind of PACK_KINDS) {
      expect(coverName(kind, "valves")).toBe("valves");
      expect(coverName(kind)).toBe(kind === "god" ? "god" : "mixed");
    }
    expect(coverName("wardrobe")).toBe("wardrobe");
  });
  test("a set without a picture yet wears the Mixed cover, never a hole", () => {
    expect(coverName("mini", "not-painted" as never)).toBe("mixed");
  });
  test("lists load the small crop lazily, the stage the large picture at once; both carry the digest", () => {
    const mini = renderToStaticMarkup(<PackMini kind="deluxe" category="valves" />);
    expect(mini).toMatch(/public\/cards\/packs\/small\/valves\.webp\?v=[0-9a-f]+/);
    expect(mini).toContain('loading="lazy"');
    // The page beside a small pack writes its size; on the picture it would lie over the name.
    expect(mini).not.toContain("pk-mini-count");
    expect(renderToStaticMarkup(<PackMini kind="deluxe" category="valves" large />)).toContain("pk-mini-count");
    expect(renderToStaticMarkup(<ItemPackMini kind="gadget" />)).toContain("packs/small/gadget.webp");
    const stage = renderToStaticMarkup(<PackCover kind="deluxe" category="valves" large />);
    expect(stage).toMatch(/public\/cards\/packs\/valves\.webp\?v=[0-9a-f]+/);
    expect(stage).toContain('loading="eager"');
  });
});
