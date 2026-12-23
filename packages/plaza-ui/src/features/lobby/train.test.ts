import { DEFAULT_AVATAR, type LobbyPerson } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { clearJumps, jumpAge, startJump } from "./jump";
import { placeRiders, type DrawPerson } from "./lobby-draw";
import { trainJump, trainOf, TrainView } from "./train";

const person = (sub: string, more: Partial<LobbyPerson> = {}): LobbyPerson => ({
  sub,
  name: sub,
  initials: "A",
  avatar: DEFAULT_AVATAR,
  photo: null,
  x: 0,
  y: 0,
  facing: "down",
  badge: null,
  seat: null,
  idle: false,
  away: false,
  focus: null,
  bubble: null,
  ...more,
});
const behind = (sub: string, to: string, t: number) => person(sub, { following: { sub: to, t } });

afterEach(() => clearJumps());

test("trainOf: the line, leader first; null for someone in none", () => {
  const people = [behind("c", "b", 3), person("a"), behind("b", "a", 1), person("x")];
  expect(trainOf(people, "c")).toEqual(["a", "b", "c"]);
  expect(trainOf(new Map(people.map((one) => [one.sub, one])).values(), "a")).toEqual(["a", "b", "c"]);
  expect(trainOf(people, "x")).toBeNull();
});

test("a hop ripples down the line behind whoever hopped", () => {
  const people = new Map(
    [person("a"), behind("b", "a", 1), behind("c", "a", 2), behind("far", "a", 3)].map((one, i) => [
      one.sub,
      { person: one, back: i > 0 && i < 3 ? i * 38 : null },
    ]),
  );
  trainJump(people, "a", 1_000);
  expect(jumpAge("a", 1_200)).toBe(200);
  expect(jumpAge("b", 1_200)).toBeLessThan(200);
  expect(jumpAge("c", 1_200)).toBeLessThan(jumpAge("b", 1_200)!);
  // Not in line yet: they keep walking.
  expect(jumpAge("far", 1_200)).toBeNull();
});

describe("your followers on your own screen", () => {
  test("they start with your first step, keep their distance round a corner and stop with you", () => {
    const view = new TrainView();
    const you = { x: 0, y: 0 };
    const step = (dx: number, dy: number) => {
      you.x += dx;
      you.y += dy;
      view.lead(you);
      return view.behind("b", 38, { x: 0, y: 0, facing: "down", moving: true }, 16);
    };
    for (let i = 0; i < 60; i++) step(3.9, 0);
    const still = step(0, 0)!;
    expect(you.x - still.x).toBeCloseTo(38, 0);
    const first = step(3.9, 0)!;
    expect(first.x - still.x).toBeCloseTo(3.9, 0);
    expect(first).toMatchObject({ moving: true, facing: "right" });
    for (let i = 0; i < 5; i++) step(0, 3.9);
    const corner = step(0, 3.9)!;
    // Still on the straight before the corner, not cutting it.
    expect(Math.abs(corner.y)).toBeLessThan(0.5);
    for (let i = 0; i < 20; i++) step(0, 3.9);
    step(0, 0);
    expect(step(0, 0)).toMatchObject({ moving: false, facing: "down" });
  });

  test("lined up while you stood still, they set off with your first step", () => {
    const view = new TrainView();
    view.lead({ x: 100, y: 100 });
    const heard = (y: number) => ({ x: 100, y, facing: "down" as const, moving: false });
    // On their way to their place: drawn where they are.
    expect(view.behind("b", 38, heard(80), 16)).toBeNull();
    expect(view.behind("b", 38, heard(62), 16)).toMatchObject({ x: 100, y: 62 });
    expect(view.behind("c", 76, heard(24), 16)).toMatchObject({ x: 100, y: 24 });
    view.lead({ x: 104, y: 100 });
    expect(view.behind("c", 76, heard(24), 16)!.y).toBeCloseTo(28, 0);
  });

  test("changing how someone is placed fades instead of jumping", () => {
    const view = new TrainView();
    view.settle("b", "track", { x: 0, y: 0 }, 16);
    expect(view.settle("b", "led", { x: 60, y: 0 }, 16).x).toBeLessThan(10);
    for (let i = 0; i < 60; i++) view.settle("b", "led", { x: 60, y: 0 }, 16);
    expect(view.settle("b", "led", { x: 60, y: 0 }, 16).x).toBeCloseTo(60, 0);
  });
});

test("someone on a back goes up with the carrier's hop, from the carrier's drawn spot", () => {
  const drawn = (one: LobbyPerson, x: number): DrawPerson => ({
    entry: { person: one } as DrawPerson["entry"],
    pos: { x, y: 50 },
    isYou: false,
    walking: true,
    facing: "right",
  });
  const people = [drawn(person("rider", { riding: "a" }), 10), drawn(person("a"), 90)];
  placeRiders(people, 16, 1_000);
  const rest = people[0]!.ride!.lift;
  expect(people[0]!.pos).toEqual({ x: 90, y: 50 });
  expect(people[1]!.carrying).toBe(people[0]);
  startJump("a", 1_000);
  placeRiders(people, 16, 1_225);
  expect(people[0]!.ride!.lift - rest).toBeCloseTo(28, 0);
});
