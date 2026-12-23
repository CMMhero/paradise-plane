import { LobbyInteraction, type LobbyFacing } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import type { DrawPerson } from "./lobby-draw";
import { clearTogether, placeTogether, startTogether, TOGETHER } from "./together";

afterEach(clearTogether);

const person = (sub: string, x: number, y: number, seat: string | null = null): DrawPerson =>
  ({
    entry: { person: { sub, seat } },
    pos: { x, y },
    isYou: false,
    walking: false,
    facing: "down" as LobbyFacing,
  }) as unknown as DrawPerson;

/** The two as drawn `age` ms after `action` started; 60 apart unless told. */
function frame(action: LobbyInteraction, age: number, people = [person("a", 100, 100), person("b", 160, 110)]) {
  startTogether("a", "b", action, 0);
  placeTogether(people, age, false);
  return people;
}

describe("together", () => {
  test.each(LobbyInteraction.options)(
    "%s: both play it, start and end where they stand, and it is over in time",
    (action) => {
      const { ms } = TOGETHER[action];
      for (const age of [0, ms - 0.01]) {
        const [a, b] = frame(action, age);
        expect(a!.pos.x).toBeCloseTo(100, 1);
        expect(b!.pos.x).toBeCloseTo(160, 1);
        expect(a!.pair && b!.pair).toBeTruthy();
      }
      const after = frame(action, ms);
      expect(after.every((one) => one.pair === undefined)).toBe(true);
    },
  );

  test("a hug brings them side by side, facing each other, on one line", () => {
    const [a, b] = frame("hug", 1_200);
    expect(b!.pos.x - a!.pos.x).toBeGreaterThan(8);
    expect(b!.pos.x - a!.pos.x).toBeLessThan(20);
    expect(Math.abs(b!.pos.y - a!.pos.y)).toBeLessThan(1);
    expect([a!.facing, b!.facing]).toEqual(["right", "left"]);
    expect(a!.pair!.hands).toBeDefined();
  });

  test("someone on a chair stays on it, the other comes to them, and nobody is drawn far from where they stand", () => {
    const [a, b] = frame("fist-bump", 700, [person("a", 100, 100), person("b", 150, 100, "sofa-1")]);
    expect(b!.pos).toEqual({ x: 150, y: 100 });
    expect(b!.facing).toBe("down");
    expect(a!.pos.x).toBeCloseTo(120, 0);
    const [far] = frame("hug", 1_200, [person("a", 0, 0), person("b", 140, 0)]);
    expect(far!.pos.x).toBeLessThanOrEqual(34);
  });

  test("someone with their hands on a machine keeps them there and keeps their side", () => {
    const at = { ...person("b", 160, 100), station: { pose: { hands: true } } } as unknown as DrawPerson;
    for (const action of LobbyInteraction.options) {
      const [, b] = frame(action, 700, [person("a", 100, 100), { ...at }]);
      expect(b!.pos).toEqual({ x: 160, y: 100 });
      expect(b!.facing).toBe("down");
      expect([b!.pair!.gesture, b!.pair!.hands, b!.pair!.lift]).toEqual([null, undefined, 0]);
    }
  });

  test("walking off ends it for both, eased out rather than cut", () => {
    startTogether("a", "b", "hug", 0);
    const at = (age: number, walking = false) => {
      const people = [{ ...person("a", 100, 100), walking }, person("b", 160, 100)];
      placeTogether(people, age, false);
      return people[0]!;
    };
    const held = at(1_000).pos.x;
    const leaving = at(1_050, true).pos.x;
    expect(leaving).toBeCloseTo(held, 0);
    const later = at(1_140, true).pos.x;
    expect(later).toBeGreaterThan(100);
    expect(later).toBeLessThan(held);
    expect(at(1_300, true).pair).toBeUndefined();
  });

  test("a new play replaces the last one of either", () => {
    startTogether("a", "b", "dance", 0);
    startTogether("b", "c", "hug", 500);
    const people = [person("a", 0, 0), person("b", 50, 0), person("c", 90, 0)];
    placeTogether(people, 900, false);
    expect(people.map((one) => one.pair !== undefined)).toEqual([false, true, true]);
  });

  test("reduced motion: nobody slides or hops, they only turn to each other", () => {
    startTogether("a", "b", "high-five", 0);
    const people = [person("a", 100, 100), person("b", 160, 100)];
    placeTogether(people, 520, true);
    expect(people[0]).toMatchObject({ pos: { x: 100, y: 100 }, facing: "right", pair: { lift: 0, turn: 0 } });
  });
});
