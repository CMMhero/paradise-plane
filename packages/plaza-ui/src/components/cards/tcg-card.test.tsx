import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { cardNumber, finishLabel, FINISH_ORDER } from "./card-model";
import { ballValve, elbow, gateValve } from "./fixtures";
import { TcgCard } from "./tcg-card";

describe("TcgCard", () => {
  test.each(FINISH_ORDER)("renders the %s finish with its class and data attribute", (finish) => {
    const html = renderToStaticMarkup(<TcgCard card={gateValve} finish={finish} serial={7} />);
    expect(html).toContain(`tcg-ed-${finish}`);
    expect(html).toContain(`data-finish="${finish}"`);
    expect(html).toContain("tcg-r-legendary");
    expect(html).toContain("tcg-col-valves");
  });

  test("a card carries its face: name, stat, art, moves, flavor and footer", () => {
    const html = renderToStaticMarkup(<TcgCard card={gateValve} total={412} editions={["first"]} />);
    expect(html).toContain("Gate Valve");
    expect(html).toContain("1500#");
    expect(html).toContain("/public/cards/art/gate-valve-duplex.webp");
    expect(html).toContain("Shut-Off");
    expect(html).toContain("Handwheel");
    expect(html).toContain("favourite");
    expect(html).toContain("131/412");
    expect(html).toContain("1st");
  });

  test("the footer pill names the finish; a standard card leaves it empty", () => {
    expect(finishLabel("standard")).toBe("");
    expect(finishLabel("foil")).toBe("FOIL");
    expect(finishLabel("holo")).toBe("HOLO");
    expect(finishLabel("rainbow")).toBe("RAINBOW");
    expect(renderToStaticMarkup(<TcgCard card={elbow} />)).toContain('<span class="tcg-c-ed"></span>');
    expect(renderToStaticMarkup(<TcgCard card={elbow} finish="holo" />)).toContain(
      '<span class="tcg-c-ed">HOLO</span>',
    );
  });

  test("a Special Edition shows its serial out of 50", () => {
    expect(finishLabel("special", 7)).toBe("SE 07/50");
    expect(finishLabel("special", 50)).toBe("SE 50/50");
    expect(renderToStaticMarkup(<TcgCard card={gateValve} finish="special" serial={7} />)).toContain("SE 07/50");
  });

  test("the pulled rarity wins over the card's own, and a mythic rainbow reads as one", () => {
    const html = renderToStaticMarkup(<TcgCard card={ballValve} rarity="mythic" finish="rainbow" />);
    expect(html).toContain("tcg-r-mythic");
    expect(html).toContain("tcg-ed-rainbow");
    expect(html).toContain("RAINBOW");
    expect(renderToStaticMarkup(<TcgCard card={elbow} rarity="rare" />)).toContain("tcg-r-rare");
  });

  test("the back face carries the Paradise Perkasa mark, and a face-down card says so", () => {
    const html = renderToStaticMarkup(<TcgCard card={elbow} down />);
    expect(html).toContain('class="cbk-mark"');
    expect(html).toContain("tcg-flip tcg-down");
    expect(html).toContain("face down");
    expect(renderToStaticMarkup(<TcgCard card={elbow} />)).not.toContain("tcg-down");
  });

  test("the back is the same for every card, so it gives nothing away", () => {
    const back = (html: string) => html.slice(html.indexOf('class="cbk"'));
    const plain = back(renderToStaticMarkup(<TcgCard card={elbow} down />));
    for (const [rarity, finish] of [
      ["rare", "holo"],
      ["legendary", "special"],
      ["class2500", "xray"],
    ] as const)
      expect(back(renderToStaticMarkup(<TcgCard card={elbow} rarity={rarity} finish={finish} down />))).toBe(plain);
  });

  test("a clickable card is a focusable button; a plain one is an image", () => {
    expect(renderToStaticMarkup(<TcgCard card={elbow} onClick={() => {}} />)).toMatch(/role="button"[^>]*tabindex="0"/);
    expect(renderToStaticMarkup(<TcgCard card={elbow} />)).toContain('role="img"');
  });

  test("card numbers are padded", () => {
    expect(cardNumber(4)).toBe("004");
    expect(cardNumber(412)).toBe("412");
  });

  test("the text block is one wrapper, the fit sets its sizes, and a cut text keeps its full copy in a title", () => {
    const html = renderToStaticMarkup(<TcgCard card={gateValve} finish="special" serial={7} />);
    expect(html).toContain("tcg-c-body");
    expect(html).toMatch(/--f-flv:[\d.]+cqw/);
    expect(html).toContain('data-fit-tier="0"');
    expect(html).not.toContain("title=");
    const long = { ...gateValve, flavor: "Very long flavor text goes on and on about nothing. ".repeat(9) };
    const cut = renderToStaticMarkup(<TcgCard card={long} />);
    expect(cut).toContain("data-clamped");
    expect(cut).toContain("title=");
  });
});
