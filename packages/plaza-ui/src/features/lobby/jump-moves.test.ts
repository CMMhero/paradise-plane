import { DEFAULT_AVATAR, LOBBY_EXTRAS, LOBBY_HATS, LOBBY_OUTFITS, LOBBY_SHOES } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  clearJumps,
  hopHeight,
  JUMP_MS,
  jumpAge,
  jumpNow,
  jumpPose,
  moveHeight,
  moveMs,
  NOD_HEIGHT,
  startJump,
} from "./jump";
import { HOP, JUMPERS, jumpMoveFor, jumpMoveOf } from "./jump-moves";
import { spinFacing } from "./jump-fx";
import { triggersOf } from "./live-moves";
import { rarityOfPart } from "./look-filter";
import { LIVEWEAR, LIVEWEAR_SHOES } from "./figure-livewear";

afterEach(() => clearJumps());
const wear = (over: object) => ({ ...DEFAULT_AVATAR, ...over });
const JETPACK = jumpMoveOf("extra", "jetpack")!;
const moves = JUMPERS.map((id) => {
  const [field, value] = id.split(":") as [string, string];
  return [id, jumpMoveOf(field, value)!] as const;
});

describe("which look jumps how", () => {
  test("every row is a real part, and every new thing that moves has one", () => {
    const real = new Set([
      ...LOBBY_EXTRAS.map((v) => `extra:${v}`),
      ...LOBBY_SHOES.map((v) => `shoes:${v}`),
      ...LOBBY_HATS.map((v) => `hat:${v}`),
      ...LOBBY_OUTFITS.map((v) => `outfit:${v}`),
    ]);
    for (const id of JUMPERS) expect(real, id).toContain(id);
    for (const value of Object.keys(LIVEWEAR))
      expect(jumpMoveOf("extra", value) !== null, value).toBe(triggersOf("extra", value).includes("jump"));
    for (const value of Object.keys(LIVEWEAR_SHOES)) expect(jumpMoveOf("shoes", value), value).not.toBeNull();
  });

  test("the back comes before the shoes, the shoes before the hat; a plain look hops as it did", () => {
    expect(jumpMoveFor(wear({ extra: "jetpack", shoes: "rocket-boots", hat: "propeller" }))).toBe(JETPACK);
    expect(jumpMoveFor(wear({ extra: "pin", shoes: "rocket-boots", hat: "propeller" }))).toBe(
      jumpMoveOf("shoes", "rocket-boots"),
    );
    expect(jumpMoveFor(wear({ extra: "none", shoes: "none", hat: "propeller" }))).toBe(jumpMoveOf("hat", "propeller"));
    expect(jumpMoveFor(wear({ extra: "none", shoes: "none", hat: "none", outfit: "tee" }))).toBe(HOP);
  });
});

describe("the arc", () => {
  test.each(moves)("%s leaves from and comes back to the floor, and never steps", (_id, move) => {
    expect(moveHeight(move, 0)).toBe(0);
    expect(moveHeight(move, move.wind)).toBe(0);
    expect(moveHeight(move, move.wind + move.air)).toBe(0);
    let last = 0;
    let top = 0;
    for (let age = 0; age <= moveMs(move); age += 4) {
      const h = moveHeight(move, age);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(Math.abs(h - last)).toBeLessThan(4);
      last = h;
      top = Math.max(top, h);
    }
    expect(top).toBeGreaterThan(move.height - 0.5);
    expect(top).toBeLessThan(72);
    expect(moveMs(move)).toBeLessThan(2_200);
  });

  test("a plain hop is still the old one", () => {
    for (let age = 0; age < JUMP_MS; age += 25) expect(moveHeight(HOP, age)).toBe(hopHeight(age));
  });

  test("winds up, pushes off, hangs there and lands", () => {
    const at = (age: number) => ({ ...jumpPose(age, false, JETPACK)! });
    const { wind, air, rise } = JETPACK;
    expect(at(wind - 1)).toMatchObject({ lift: 0, burst: 0, fly: 0 });
    expect(at(wind - 1).wind).toBeGreaterThan(0.9);
    expect(at(wind + 1).burst).toBeGreaterThan(0.9);
    expect(at(wind + air * (rise + 0.1))).toMatchObject({ fly: 1, rise: 0 });
    expect(at(wind + air * 0.8).rise).toBeLessThan(0);
    expect(at(wind + air).land).toBe(1);
  });

  test("reduced motion: the small nod, and nothing worn reacts", () => {
    const peak = jumpPose(JUMP_MS / 2, true, JETPACK)!;
    expect(peak.lift).toBeCloseTo(NOD_HEIGHT);
    expect(peak).toMatchObject({ wind: 0, burst: 0, fly: 0, land: 0, squash: 0, dust: null });
    expect(jumpPose(JUMP_MS, true, JETPACK)).toBeNull();
  });
});

describe("cut short", () => {
  test("a second jump in the air goes on from where they are", () => {
    startJump("a", 1_000, JETPACK);
    const before = jumpNow("a", 1_700, false)!.lift;
    startJump("a", 1_700, JETPACK);
    expect(before).toBeGreaterThan(40);
    expect(Math.abs(jumpNow("a", 1_700, false)!.lift - before)).toBeLessThan(0.5);
    let last = before;
    for (let now = 1_704; now < 1_700 + moveMs(JETPACK); now += 4) {
      const lift = jumpNow("a", now, false)?.lift ?? 0;
      expect(Math.abs(lift - last)).toBeLessThan(4);
      last = lift;
    }
    expect(last).toBe(0);
  });

  test("a seat brings them down in a moment, and the jump is over", () => {
    startJump("a", 1_000, JETPACK);
    const top = jumpNow("a", 1_700, false)!.lift;
    expect(jumpNow("a", 1_700, false, true)!.lift).toBeCloseTo(top);
    const half = jumpNow("a", 1_760, false, true)!.lift;
    expect(half).toBeLessThan(top);
    expect(half).toBeGreaterThan(0);
    expect(jumpNow("a", 1_900, false, true)).toBeNull();
    expect(jumpAge("a", 1_900)).toBeNull();
  });

  test("the pose is reused: a frame makes nothing", () => {
    startJump("a", 0, JETPACK);
    expect(jumpNow("a", 300, false)).toBe(jumpNow("a", 316, false));
  });
});

test("a pirouette starts and ends the way they faced", () => {
  const twirl = jumpMoveOf("shoes", "ballet")!;
  const seen = new Set<string>();
  startJump("a", 0, twirl);
  for (let now = 0; now < moveMs(twirl); now += 16) seen.add(spinFacing(jumpNow("a", now, false), "right"));
  expect(seen.size).toBe(4);
  expect(spinFacing(jumpNow("a", twirl.wind + twirl.air - 20, false), "right")).toBe("right");
  expect(spinFacing(null, "up")).toBe("up");
});

test("everything new is epic or better", () => {
  const high = new Set(["epic", "legendary", "mythic"]);
  for (const value of Object.keys(LIVEWEAR)) expect(high, value).toContain(rarityOfPart("extra", value));
  for (const value of Object.keys(LIVEWEAR_SHOES)) expect(high, value).toContain(rarityOfPart("shoes", value));
});
