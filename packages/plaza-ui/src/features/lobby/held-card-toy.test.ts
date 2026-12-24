import { describe, expect, test } from "vite-plus/test";
import { CARD_SHOW_MS, phaseOf, shownLevel, shownPop, viewOf } from "./held-card-toy";

describe("holding a card up", () => {
  test("rises, rests and comes down, smoothly, inside the show", () => {
    expect(shownLevel(-1, false)).toBe(0);
    expect(shownLevel(0, false)).toBe(0);
    expect(shownLevel(CARD_SHOW_MS + 1, false)).toBe(0);
    expect(shownLevel(CARD_SHOW_MS / 2, false)).toBe(1);
    let last = 0;
    for (let ms = 0; ms <= CARD_SHOW_MS; ms += 8) {
      const k = shownLevel(ms, false);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      expect(Math.abs(k - last)).toBeLessThan(0.06);
      last = k;
    }
  });

  test("reduced motion: up for the whole show, no pop", () => {
    expect(shownLevel(10, true)).toBe(1);
    expect(shownLevel(CARD_SHOW_MS - 10, true)).toBe(1);
    expect(shownLevel(CARD_SHOW_MS + 10, true)).toBe(0);
    expect(shownPop(10, true)).toBe(1);
  });

  test("the pop overshoots and settles at full size", () => {
    const peak = Math.max(...Array.from({ length: 60 }, (_, i) => shownPop(200 + i * 10, false)));
    expect(peak).toBeGreaterThan(1);
    expect(shownPop(1_500, false)).toBeCloseTo(1, 5);
  });
});

describe("which side is seen", () => {
  test("the face from the front, turned and narrower from the side, the back from behind", () => {
    expect(viewOf(false, 0)).toEqual({ side: "front", squeeze: 1 });
    for (const toe of [-1, 1] as const) {
      const view = viewOf(false, toe);
      expect(view.side).toBe("front");
      expect(view.squeeze).toBeLessThan(0.7);
      expect(view.squeeze).toBeGreaterThan(0.4);
    }
    expect(viewOf(true, 0)).toEqual({ side: "back", squeeze: 1 });
    expect(viewOf(true, 1).side).toBe("back");
  });
});

describe("phaseOf", () => {
  test("is steady per person and spreads between people", () => {
    expect(phaseOf("ana")).toBe(phaseOf("ana"));
    const phases = new Set(["ana", "budi", "citra", "dewi", "eko", "fajar"].map(phaseOf));
    expect(phases.size).toBe(6);
    for (const p of phases) {
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
    }
  });
});
