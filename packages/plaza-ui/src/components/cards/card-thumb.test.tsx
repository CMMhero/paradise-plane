import { SERIES_1 } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { cardOfRef } from "./card-ref";
import { CardThumb, InspectableCardThumb } from "./card-thumb";

const card = SERIES_1[0]!;

describe("cardOfRef", () => {
  test("reads a showcase ref, a bare id with its finish, and refuses unknown ids", () => {
    expect(cardOfRef(`${card.id}:holo`)).toEqual({ card, finish: "holo" });
    expect(cardOfRef(card.id, "foil")).toEqual({ card, finish: "foil" });
    expect(cardOfRef(`${card.id}:sparkly`)).toEqual({ card, finish: "standard" });
    expect(cardOfRef("S9-999:foil")).toBeNull();
    expect(cardOfRef(null)).toBeNull();
  });
});

describe("CardThumb", () => {
  test("draws the real card face, static, with its rarity and finish", () => {
    const html = renderToStaticMarkup(<CardThumb card={card} finish="foil" className="w-12" />);
    expect(html).toContain(`data-card-thumb="${card.id}"`);
    expect(html).toContain(`data-rarity="${card.rarity}"`);
    expect(html).toContain("tcg-ed-foil");
    expect(html).toContain("--tcg-rc:");
    expect(html).toContain(card.name);
    // Not a tap target by itself: no tab stop, no button role.
    expect(html).not.toContain("tabindex");
    expect(html).toContain('role="img"');
  });

  test("the inspectable thumb is one labelled button", () => {
    const html = renderToStaticMarkup(<InspectableCardThumb card={card} finish="holo" />);
    expect(html).toMatch(/<button[^>]*type="button"/);
    expect(html).toContain(`aria-label="Inspect ${card.name}`);
    expect(html).toContain(`data-inspect-card="${card.id}"`);
  });
});
