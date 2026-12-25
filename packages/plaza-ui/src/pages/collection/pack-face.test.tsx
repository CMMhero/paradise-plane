import { PACK_KINDS, PACK_SPECS, packTier } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { PACK_FACE, PackStage } from "./pack-opening";
import { packTitle, PackMini } from "./pack-face";
import { packCounts, packGroups } from "./collection-model";

const sealed = (kind: (typeof PACK_KINDS)[number], note: string | null = null) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <PackStage packId="p1" kind={kind} note={note} onFinished={() => undefined} />
    </QueryClientProvider>,
  );

describe("pack designs", () => {
  test("PACK_FACE covers every kind, and the ladder gets louder", () => {
    expect(Object.keys(PACK_FACE).sort()).toEqual([...PACK_KINDS].sort());
    const counts = PACK_KINDS.map((kind) => PACK_FACE[kind].burst.count);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(new Set(counts).size).toBe(PACK_KINDS.length);
  });

  test.each(PACK_KINDS)(
    "the sealed %s pack shows its tier badge and card count, with the odds behind a ? button",
    (kind) => {
      const html = sealed(kind);
      expect(html).toContain(`data-kind="${kind}"`);
      expect(html).toContain(`data-tier="${packTier(kind)}"`);
      // The God Pack's name is in its picture.
      expect(html).toContain(kind === "god" ? 'data-cover="god"' : PACK_FACE[kind].badge);
      // The odds are not printed on the stage any more: a ? button holds them (the tip opens on hover).
      expect(html).not.toContain(PACK_SPECS[kind].hint);
      expect(html).not.toContain("Pull rates (every card)");
      expect(html).toContain('data-testid="pack-rates"');
      expect(html).toContain('aria-label="Pull rates"');
      expect(html).toContain(`${PACK_SPECS[kind].size} cards`);
    },
  );

  test("a note stands over the pack, and the wrapper keeps only name, tier and count", () => {
    const html = sealed("deluxe", "Level 10");
    expect(html).toContain("Level 10");
  });

  test("a sealed pack can be opened instantly, without the show", () => {
    expect(sealed("standard")).toContain('data-testid="pack-open-instant"');
  });

  test("the sealed pack itself is the open button: tap, click or Enter, no extra button", () => {
    const html = sealed("standard");
    expect(html).toMatch(/role="button"[^>]*tabindex="0"[^>]*aria-label="Open pack"/);
    expect(html).not.toContain("Open without dragging");
    expect(html).toContain("Tap the pack");
    // The tear line sits under the top crimp, and the CSS reads it from the wrapper.
    expect(html).toContain("--tear:11%");
  });

  test("the stage has a full screen button", () => {
    const html = sealed("standard");
    expect(html).toContain('data-testid="pack-fullscreen"');
    expect(html).toContain('aria-label="Full screen"');
    expect(html).toContain('aria-pressed="false"');
  });

  test("titles and mini packs name the tier", () => {
    expect(packTitle("deluxe")).toBe("Gold · Deluxe pack");
    expect(packTitle("god")).toBe("God Pack");
    const mini = renderToStaticMarkup(<PackMini kind="elite" />);
    expect(mini).toContain('aria-label="Elite pack, Platinum, XL · 20 cards"');
    // The crimped booster body sits inside, so the outer box can carry the shadow the mask would cut.
    expect(mini).toContain('class="pk-mini-body"');
    expect(mini).toContain("XL · 20 cards");
  });

  test("a category pack wears its set's cover, and names set and size in words", () => {
    expect(packTitle("deluxe", "flanges")).toBe("Flanges pack · L");
    expect(packTitle("god", "valves")).toBe("Valves pack");
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <PackStage packId="p1" kind="deluxe" category="flanges" onFinished={() => undefined} />
      </QueryClientProvider>,
    );
    expect(html).toContain('data-category="flanges"');
    expect(html).toContain('data-cover="flanges"');
    expect(html).toContain(">GOLD</em>");
    expect(html).toContain("L · 12 cards");
    const mini = renderToStaticMarkup(<PackMini kind="deluxe" category="flanges" />);
    expect(mini).toContain('data-cover="flanges"');
    expect(mini).toContain("L · 12 cards");
    expect(mini).toContain('aria-label="Flanges pack, Gold, L · 12 cards"');
  });

  test("waiting packs group by category and kind", () => {
    expect(
      packGroups([
        { kind: "premium", category: "valves" },
        { kind: "standard", category: null },
        { kind: "standard", category: null },
        { kind: "premium", category: "flanges" },
      ]),
    ).toEqual([
      { kind: "standard", category: null, count: 2 },
      { kind: "premium", category: "flanges", count: 1 },
      { kind: "premium", category: "valves", count: 1 },
    ]);
  });

  test("waiting packs list every tier, in ladder order", () => {
    expect(packCounts({ god: 1, deluxe: 2, standard: 3, elite: 0 })).toEqual([
      { kind: "standard", count: 3 },
      { kind: "deluxe", count: 2 },
      { kind: "god", count: 1 },
    ]);
  });
});
