import { readFileSync } from "node:fs";
import { SERIES } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { fitCard, fitStyle, layoutOf, MIN_SIZE, textWidth, wrapLines, FACE } from "./card-fit";
import { elbow, gateValve } from "./fixtures";

/** Every card of every series, unreleased Series 2 included. */
const ALL_CARDS = SERIES.flatMap((s) => s.cards);

describe("text measurement", () => {
  test("widths scale with size and respect the glyph tables", () => {
    expect(textWidth("", "sans", 3)).toBe(0);
    expect(textWidth("iii", "sans", 3)).toBeLessThan(textWidth("WWW", "sans", 3));
    expect(textWidth("abc", "sans", 6)).toBeCloseTo(textWidth("abc", "sans", 3) * 2, 6);
    expect(textWidth("ABC", "cond", 7.6)).toBeLessThan(textWidth("ABC", "sans", 7.6));
  });

  test("wrapping is greedy and splits a word longer than the line", () => {
    expect(wrapLines("short", "sans", 3, 80)).toBe(1);
    expect(wrapLines("word ".repeat(40), "sans", 3, 80)).toBeGreaterThan(2);
    expect(wrapLines("W".repeat(60), "sans", 3, 40)).toBeGreaterThan(2);
  });
});

describe("fitCard", () => {
  test("a short card keeps the design sizes", () => {
    const fit = fitCard(elbow, "frame");
    expect(fit.tier).toBe(0);
    expect(fit.name.size).toBe(7.6);
    expect(fit.clamped).toBe(false);
  });

  test("results are cached per card and layout, and exposed as css variables", () => {
    expect(fitCard(gateValve, "full")).toBe(fitCard(gateValve, "full"));
    expect(fitCard(gateValve, "full")).not.toBe(fitCard(gateValve, "frame"));
    const style = fitStyle(fitCard(gateValve, "full")) as Record<string, string | number>;
    expect(style["--f-flv"]).toMatch(/cqw$/);
    expect(style["--fit-panel"]).toMatch(/cqw$/);
  });

  test("only the Special Edition finish uses the full-art layout", () => {
    expect(layoutOf("special")).toBe("full");
    expect(layoutOf("rainbow")).toBe("frame");
    expect(layoutOf("holo")).toBe("frame");
    expect(layoutOf(undefined)).toBe("frame");
  });

  test("a text that cannot fit even at the smallest tier is clamped, never silently overflowed", () => {
    const long = {
      ...gateValve,
      flavor: "Very long flavor text that goes on and on about nothing in particular. ".repeat(8),
      typeLine: "Valve · ".repeat(30),
    };
    const fit = fitCard(long, "frame");
    expect(fit.clamped).toBe(true);
    expect(fit.flavor.clamped).toBe(true);
    expect(fit.bodyH).toBeLessThanOrEqual(fit.budget + 0.001);
  });

  test.each(["frame", "full"] as const)("every card in every series fits the %s layout without a cut", (layout) => {
    const tiers = new Map<number, number>();
    const offenders: string[] = [];
    for (const card of ALL_CARDS) {
      const fit = fitCard(card, layout);
      tiers.set(fit.tier, (tiers.get(fit.tier) ?? 0) + 1);
      const sizes = [fit.type.size, fit.moves[0].size, fit.flavor.size];
      if (fit.clamped) offenders.push(`${card.id} ${card.name}: clamped`);
      else if (fit.bodyH > fit.budget + 0.001)
        offenders.push(`${card.id} ${card.name}: body ${fit.bodyH.toFixed(1)} > ${fit.budget.toFixed(1)}`);
      else if (Math.min(...sizes, fit.name.size) < MIN_SIZE)
        offenders.push(`${card.id} ${card.name}: text below ${MIN_SIZE}cqw`);
      if (layout === "full" && fit.panelH > FACE.contentH * 0.5)
        offenders.push(`${card.id} ${card.name}: panel eats the art`);
    }
    // eslint-disable-next-line no-console
    console.log(layout, "cards", ALL_CARDS.length, "tiers", JSON.stringify([...tiers]));
    expect(offenders, offenders.join("\n")).toEqual([]);
  });
});

describe("css contract", () => {
  const css = readFileSync(new URL("./tcg-card.css", import.meta.url), "utf8");
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    if (start < 0) throw new Error(`no rule ${selector}`);
    return css.slice(start, css.indexOf("}", start));
  };

  test("every overlay is click-through and the text sits above the shine layer", () => {
    for (const sel of [".tcg-shine", ".tcg-art-holo", ".tcg-holo-all", ".tcg-glare"]) {
      expect(rule(sel), sel).toContain("pointer-events: none");
    }
    expect(rule(".tcg-shine")).toContain("z-index: 2");
    expect(css).toMatch(/\.tcg-c-head,\s*\.tcg-c-body \{\s*position: relative;\s*z-index: 3;/);
    expect(rule(".tcg-ed-special .tcg-c-body")).toContain("position: absolute");
  });

  test("full-art text keeps WCAG AA against the lightest possible picture", () => {
    // The panel is rgba(24, 14, 3, >= .88) over a picture that is at worst pure white.
    const panel = css.match(
      /\.tcg-ed-special \.tcg-c-body \{[^}]*linear-gradient\(180deg, rgba\(24, 14, 3, ([\d.]+)\)/,
    );
    const alpha = Number(panel?.[1]);
    expect(alpha).toBeGreaterThanOrEqual(0.88);
    const over = (c: number, bg: number) => alpha * c + (1 - alpha) * bg;
    const worst: [number, number, number] = [over(24, 255), over(14, 255), over(3, 255)];
    const lum = ([r, g, b]: number[]) => {
      const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
    };
    const ratio = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return (lum(c) + 0.05) / (lum(worst) + 0.05);
    };
    for (const colour of ["#fff7e2", "#e8d3a3", "#ffe7b0", "#ffd36b"])
      expect(ratio(colour), colour).toBeGreaterThanOrEqual(4.5);
  });
});
