import { inventoryItem } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { MOVES } from "./item-moves";
import { packCombo, readCombo, Rig, type Combo } from "./item-rig";
import { nextWrap, popCell, TOYS, WRAP_FULL } from "./item-toys";

/** Plays `id` alone: frames every `frameMs`, a press whenever `press` says so. */
function play(id: string, ms: number, press: (rig: Rig, t: number) => boolean, frameMs = 1000 / 60) {
  const item = inventoryItem(id)!;
  const toy = (TOYS[item.play] ?? MOVES[item.play])!;
  const rig = new Rig("me", item);
  rig.state = toy.make();
  const combos: Combo[] = [];
  for (let t = 0; t <= ms; t += frameMs) {
    const now = 100_000 + t;
    if (press(rig, t)) {
      const combo = rig.press ? toy.next!(rig, rig.state, now) : { step: 1, level: 1, grade: 1 };
      rig.combo = combo;
      if (combo.step === 1 && combo.grade === 1) rig.start = now;
      rig.press = { at: now, n: packCombo(combo), key: `me:${t}`, facing: "down" };
      rig.until = now + toy.ms;
      toy.onPress?.(rig, rig.state);
      combos.push(combo);
    }
    rig.tick(300, 300, now, false, false);
    toy.step?.(rig, rig.state);
    rig.resetPose();
    toy.pose(rig, rig.state);
  }
  return { rig, combos };
}

describe("what a press counts for", () => {
  test("survives the trip as one number inside the contract's range", () => {
    for (const combo of [
      { step: 1, level: 1, grade: 0 },
      { step: 37, level: 6, grade: 1 },
      { step: 998, level: 9, grade: 9 },
    ]) {
      expect(readCombo(packCombo(combo))).toEqual(combo);
      expect(packCombo(combo)).toBeLessThanOrEqual(100_000);
    }
    expect(packCombo({ step: 5_000, level: 1, grade: 1 })).toBeLessThanOrEqual(100_000);
    // An older browser sends none, or a small one: a first press.
    expect(readCombo(undefined)).toEqual({ step: 1, level: 1, grade: 1 });
    expect(readCombo(7)).toEqual({ step: 1, level: 1, grade: 1 });
  });
});

describe("bubble wrap", () => {
  test("pops one bubble a press until all sixteen are gone, then a new sheet", () => {
    let mask = 0;
    for (let i = 1; i <= 16; i++) {
      mask = nextWrap(mask);
      expect(mask.toString(2).replaceAll("0", "")).toHaveLength(i);
    }
    expect(mask).toBe(WRAP_FULL);
    expect(WRAP_FULL).toBeLessThanOrEqual(100_000);
    expect(nextWrap(mask)).toBe(1);
  });
  test("a tap pops the bubble under the finger, once", () => {
    expect(popCell(0b1, 4)).toBe(0b10001);
    expect(popCell(0b10001, 4)).toBeNull();
    expect(popCell(WRAP_FULL, 4)).toBe(0b10000);
  });
});

describe("juggling", () => {
  type Balls = { balls: { from: number; h: number }[]; count: number; dropped: number };
  /** Presses at the given times, each once. */
  const at = (...times: number[]) => {
    let next = 0;
    return (_: Rig, t: number) => next < times.length && t >= times[next]! && ++next > 0;
  };

  test("each press in time adds a ball, to five, and no two land in one hand at once", () => {
    const { rig, combos } = play("juggling-balls", 6_000, at(0, 600, 1_200, 1_800, 2_400));
    expect(combos.map((c) => c.level)).toEqual([1, 2, 3, 4, 5]);
    const { balls, count } = rig.state as Balls;
    expect(count).toBe(5);
    const landings = balls.map((b) => b.from + b.h);
    expect(new Set(landings).size).toBe(5);
  });
  test("one press off the beat is forgiven, two bring them all down", () => {
    const { combos, rig } = play("juggling-balls", 2_300, at(0, 600, 1_500, 2_100));
    expect(combos.map((c) => c.grade)).toEqual([1, 1, 0, 9]);
    expect((rig.state as Balls).dropped).toBeGreaterThan(0);
  });
});

describe("lato-lato", () => {
  type Lato = { a: number; w: number; clack: number; full: boolean };
  const onTheClack = (rig: Rig, t: number) => {
    if (!rig.press) return t > 50;
    const s = rig.state as Lato;
    return rig.now - s.clack < 1 && rig.since > 0.4;
  };
  test("pressed on the clack it climbs over the top; left alone it settles", () => {
    const { rig } = play("lato-lato", 5_000, onTheClack);
    expect(rig.combo.level).toBeGreaterThanOrEqual(5);
    expect((rig.state as Lato).full).toBe(true);
    const calm = play("lato-lato", 11_000, (r, t) => t < 5_000 && onTheClack(r, t));
    expect((calm.rig.state as Lato).a).toBeLessThan(0.05);
  });
  test("swings the same at 30 and 120 frames a second", () => {
    const once = (_: Rig, t: number) => t === 0;
    const slow = play("lato-lato", 1_000, once, 1000 / 30).rig.state as Lato;
    const fast = play("lato-lato", 1_000, once, 1000 / 120).rig.state as Lato;
    expect(Math.abs(slow.a - fast.a)).toBeLessThan(0.25);
  });
});

describe("takraw", () => {
  test("kicked as it comes down it stays up; far too early it is sliced away", () => {
    const good = play("takraw-ball", 4_000, (rig, t) => t === 0 || rig.since > 0.76);
    expect(good.rig.combo.step).toBeGreaterThanOrEqual(5);
    const early = play("takraw-ball", 500, (rig, t) => t === 0 || (rig.since > 0.3 && rig.combo.grade === 1));
    expect(early.rig.combo).toEqual({ step: 1, level: 1, grade: 0 });
  });
});
