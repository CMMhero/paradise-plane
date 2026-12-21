import { PACK_KINDS, PACK_SPECS, packTier } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { PACK_FACE, PackStage } from "./pack-opening";
import { packTitle, PackMini } from "./pack-face";
import { packCounts } from "./collection-model";

const sealed = (kind: (typeof PACK_KINDS)[number], note: string | null = null) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <PackStage packId="p1" kind={kind} note={note} local={[]} onFinished={() => undefined} />
    </QueryClientProvider>,
  );

describe("pack designs", () => {
  test("PACK_FACE covers every kind, and the ladder gets louder", () => {
    expect(Object.keys(PACK_FACE).sort()).toEqual([...PACK_KINDS].sort());
    const counts = PACK_KINDS.map((kind) => PACK_FACE[kind].burst.count);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(new Set(counts).size).toBe(PACK_KINDS.length);
  });

  test.each(PACK_KINDS)("the sealed %s pack shows its tier badge, card count and odds hint", (kind) => {
    const html = sealed(kind);
    expect(html).toContain(`data-kind="${kind}"`);
    expect(html).toContain(`data-tier="${packTier(kind)}"`);
    expect(html).toContain(PACK_FACE[kind].badge);
    expect(html).toContain(PACK_SPECS[kind].hint);
    expect(html).toContain(`${PACK_SPECS[kind].size} CARDS PER PACK`);
    expect(html).toContain("tcg-pk-crest");
  });

  test("a note replaces the foot line but never the hint", () => {
    const html = sealed("deluxe", "Level 10");
    expect(html).toContain("Level 10");
    expect(html).not.toContain(PACK_FACE.deluxe.foot);
    expect(html).toContain(PACK_SPECS.deluxe.hint);
  });

  test("titles and mini packs name the tier", () => {
    expect(packTitle("deluxe")).toBe("Gold · Deluxe pack");
    expect(packTitle("god")).toBe("God Pack");
    const mini = renderToStaticMarkup(<PackMini kind="elite" />);
    expect(mini).toContain("PLATINUM");
    expect(mini).toContain("7 cards");
  });

  test("waiting packs list every tier, in ladder order", () => {
    expect(packCounts({ god: 1, deluxe: 2, standard: 3, elite: 0 })).toEqual([
      { kind: "standard", count: 3 },
      { kind: "deluxe", count: 2 },
      { kind: "god", count: 1 },
    ]);
  });
});
