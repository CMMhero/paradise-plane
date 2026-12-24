import { LOBBY_CHAT_BUBBLES, LOBBY_COLORS } from "@plaza/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { bubbleColours } from "../../components/cosmetics/bubble-palette";
import { drawChatBubble, wrapLines, type BubbleScene } from "./bubble-styles";

/** A context that takes any call; 6 units a character. */
function fakeCtx() {
  const fillText = vi.fn();
  const saved: unknown[] = [];
  const calls: Record<string, unknown> = {
    fillText,
    measureText: (text: string) => ({ width: text.length * 6 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    globalAlpha: 1,
    save: () => void saved.push(calls.globalAlpha),
    restore: () => void (calls.globalAlpha = saved.pop()),
  };
  const ctx = new Proxy(calls, {
    get: (target, key: string) => (key in target ? target[key] : (target[key] = () => {})),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fillText };
}

const scene: BubbleScene = { size: 12, width: 600, font: "sans-serif", now: 5_000, reducedMotion: false };
const LONG =
  "Please move the flange pallets to bay seven before the truck comes, then call me when they are all counted";

const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel(((n >> 16) & 255) / 255) +
    0.7152 * channel(((n >> 8) & 255) / 255) +
    0.0722 * channel((n & 255) / 255)
  );
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("chat bubble styles", () => {
  it("keeps the words readable on every colour they can sit on", () => {
    for (const style of LOBBY_CHAT_BUBBLES) {
      for (const colour of style === "tint" ? [...LOBBY_COLORS, "#000000", "#ffffff", "nonsense"] : [""]) {
        const { ink, paper } = bubbleColours(style, colour);
        expect(paper.length, style).toBeGreaterThan(0);
        for (const under of paper) expect(contrast(ink, under), `${style} on ${under}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("draws one to four lines and the typing dots, inside the room at both walls", () => {
    for (const style of LOBBY_CHAT_BUBBLES)
      for (const text of ["Hi", LONG, null])
        for (const x of [2, 300, 598])
          for (const reducedMotion of [false, true]) {
            const { ctx, fillText } = fakeCtx();
            drawChatBubble(ctx, { ...scene, reducedMotion }, style, "#4f8ef7", text, x, 200);
            if (text === null) expect(fillText).not.toHaveBeenCalled();
            else expect(fillText).toHaveBeenCalledTimes(text === LONG ? 4 : 1);
            for (const [line, left, top] of fillText.mock.calls as [string, number, number][]) {
              expect(left, style).toBeGreaterThan(4);
              expect(left + line.length * 6, style).toBeLessThan(596);
              expect(top, style).toBeLessThan(200);
            }
            expect(ctx.globalAlpha).toBe(1);
          }
  });

  it("wraps on words and stops at four lines", () => {
    const { ctx } = fakeCtx();
    expect(wrapLines(ctx, "one two three", 45)).toEqual(["one two", "three"]);
    expect(wrapLines(ctx, LONG, 60)).toHaveLength(4);
  });
});
