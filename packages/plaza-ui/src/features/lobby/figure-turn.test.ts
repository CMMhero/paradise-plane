import { beforeEach, describe, expect, it } from "vite-plus/test";
import { forgetTurns, stepTurn, TURN_MIN, TURN_MS, turnCount, turnOf, turnScale, type Turn } from "./figure-turn";

const fresh = (): Turn => ({ shown: "left", open: 1, last: 0, seen: 0 });
beforeEach(() => forgetTurns());

describe("stepTurn", () => {
  it("narrows, swaps at the narrowest and opens again, in TURN_MS", () => {
    const st = fresh();
    let swappedAt = -1;
    let min = 1;
    for (let ms = 0; ms <= TURN_MS + 16; ms += 4) {
      stepTurn(st, "down", 4);
      min = Math.min(min, st.open);
      if (swappedAt < 0 && st.shown === "down") swappedAt = ms;
    }
    expect(swappedAt).toBeGreaterThan(TURN_MS / 2 - 12);
    expect(swappedAt).toBeLessThan(TURN_MS / 2 + 12);
    expect(min).toBe(0);
    expect(st.open).toBe(1);
  });
  it("turns right round through the side between, never straight from one profile to the other", () => {
    for (const [from, to, by] of [
      ["left", "right", "down"],
      ["right", "left", "down"],
      ["up", "down", "right"],
    ] as const) {
      const st: Turn = { ...fresh(), shown: from };
      const seen: string[] = [];
      let ms = 0;
      for (; ms < 400 && !(st.shown === to && st.open === 1); ms += 8) {
        stepTurn(st, to, 8);
        if (seen.at(-1) !== st.shown) seen.push(st.shown);
      }
      expect(seen).toEqual([from, by, to]);
      expect(ms).toBeLessThan(TURN_MS * 1.6);
    }
  });
  it("is the same at 30 and 144 frames a second", () => {
    const a = fresh();
    const b = fresh();
    // The same 120 ms either way: 3 frames at 25 fps, 15 at 125 fps (the frame grain differs a little).
    for (let i = 0; i < 3; i++) stepTurn(a, "up", 40);
    for (let i = 0; i < 15; i++) stepTurn(b, "up", 8);
    expect(a.shown).toBe(b.shown);
    expect(Math.abs(a.open - b.open)).toBeLessThan(0.3);
  });
  it("keeps narrow instead of flickering when the facing changes again mid-turn", () => {
    const st = fresh();
    stepTurn(st, "right", 30);
    stepTurn(st, "left", 20);
    expect(st.shown).toBe("left");
    expect(st.open).toBeGreaterThan(0);
    expect(turnScale(st.open)).toBeGreaterThanOrEqual(TURN_MIN);
  });
  it("survives a stalled frame", () => {
    const st = fresh();
    stepTurn(st, "down", 600_000);
    stepTurn(st, "down", Number.NaN);
    expect(Number.isFinite(st.open)).toBe(true);
  });
});

describe("turnOf", () => {
  it("starts in its facing, snaps on request and keeps no state without a seed", () => {
    expect(turnOf(0, "left", 0, false)).toBeNull();
    const st = turnOf(7, "left", 1000, false)!;
    expect(st.shown).toBe("left");
    turnOf(7, "right", 1016, false);
    expect(st.shown).toBe("left");
    turnOf(7, "right", 1032, true);
    expect(st.shown).toBe("right");
    expect(st.open).toBe(1);
    expect(turnCount()).toBe(1);
  });
  it("forgets someone not seen for a while", () => {
    const st = turnOf(7, "left", 1000, false)!;
    st.open = 0.3;
    const again = turnOf(7, "up", 9000, false)!;
    expect(again.shown).toBe("up");
    expect(again.open).toBe(1);
  });
});
