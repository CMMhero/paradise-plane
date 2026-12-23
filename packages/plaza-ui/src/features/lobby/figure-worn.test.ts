import { DEFAULT_AVATAR, LOBBY_EXTRAS, type LobbyFacing } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { drawFigure, restPose, type Figure } from "./figure-draw";
import { bodyAnchors, bounceOf, handOnScreen, handSlot, SWING_MAX, swingOf, viewOf, type Motion } from "./figure-worn";
import { WORN, wornOf } from "./figure-worn-art";

const FACINGS: readonly LobbyFacing[] = ["down", "up", "left", "right"];
const ctx = () =>
  new Proxy({} as Record<string | symbol, unknown>, {
    get: (t, key) => (key in t ? t[key] : typeof key === "string" ? () => ({ addColorStop() {} }) : undefined),
    set: (t, key, value) => {
      t[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
const draw = (extra: (typeof LOBBY_EXTRAS)[number], facing: LobbyFacing, over: Partial<Figure> = {}) =>
  drawFigure(ctx(), {
    avatar: { ...DEFAULT_AVATAR, extra },
    initials: "AB",
    photo: null,
    facing,
    seated: false,
    walking: false,
    now: 1000,
    reducedMotion: false,
    font: "sans-serif",
    photos: { get: () => null },
    pose: restPose(),
    ...over,
  });
const motion = (over: Partial<Motion> = {}): Motion => ({
  t: 1000,
  seed: 3,
  stride: 1,
  phase: 0,
  h: 14,
  seated: false,
  headY: -12,
  ...over,
});

describe("anchors", () => {
  test("the right hand is on the screen's left from the front, near facing right, far facing left", () => {
    expect(FACINGS.map((f) => handSlot(f, "right"))).toEqual([0, 1, 0, 1]);
    for (const f of FACINGS) expect(handSlot(f, "left")).not.toBe(handSlot(f, "right"));
    expect(viewOf("right", false)).toBe("near");
    expect(viewOf("left", false)).toBe("far");
    expect(viewOf("right", true)).toBe("far");
  });

  test("a cup is held in front of the body, a bag hangs lower, and an empty hand rests", () => {
    const right = (extra: (typeof LOBBY_EXTRAS)[number]) => {
      draw(extra, "right");
      const { x, y } = bodyAnchors.hands[handSlot("right", "right")];
      return { x, y };
    };
    const cup = right("coffee");
    const bag = right("tote");
    const empty = right("none");
    expect(cup.x).toBeGreaterThan(empty.x + 4);
    expect(cup.y).toBeLessThan(empty.y);
    expect(bag.y).toBeCloseTo(empty.y, 0);
    // Facing left it is the far hand, behind the body, reaching the other way.
    draw("coffee", "left");
    const far = bodyAnchors.hands[handSlot("left", "right")];
    expect(far.x).toBeLessThan(-8);
    expect(far.behind).toBe(true);
  });

  test("the hand moves with the stride and rides the squash and lean on screen", () => {
    draw("tote", "right", { pose: { ...restPose(), stride: 1, phase: Math.PI / 2 } });
    const a = bodyAnchors.hands[1].x;
    draw("tote", "right", { pose: { ...restPose(), stride: 1, phase: -Math.PI / 2 } });
    expect(Math.abs(bodyAnchors.hands[1].x - a)).toBeGreaterThan(2);
    draw("none", "right", { lean: 0.2 });
    const out = handOnScreen(1, { x: 0, y: 0 });
    // Leaning into the walk carries the hand forward.
    expect(out.x).toBeGreaterThan(bodyAnchors.hands[1].x);
  });

  test("a chair hides the hands from behind", () => {
    draw("coffee", "up", { seated: true, pose: { ...restPose(), sit: 1 } });
    expect(bodyAnchors.hands[0].shown || bodyAnchors.hands[1].shown).toBe(false);
  });
});

describe("worn pieces", () => {
  test("every extra is worn on the body or is part of the head", () => {
    for (const extra of LOBBY_EXTRAS)
      if (!["none", "headphones", "earrings", "mask", "headset"].includes(extra))
        expect(wornOf(extra), extra).not.toBeNull();
  });

  test("things on the back are over the body from behind and behind it from the front", () => {
    for (const extra of ["backpack", "cape", "guitar", "katana", "wings", "jetpack", "dragon-wings"] as const) {
      const piece = WORN[extra].pieces[0]!;
      const [front, near, far, back] = piece.layer!;
      expect(back, extra).toBe(3);
      for (const layer of [front, near, far]) expect(layer!, extra).toBeLessThan(2);
    }
  });

  test("nothing worn on the body vanishes from any side without another piece standing in", () => {
    for (const extra of [
      "backpack",
      "satchel",
      "laptop-bag",
      "scarf",
      "sash",
      "lei",
      "sarung-drape",
      "tail",
      "parrot",
    ] as const)
      for (const view of [0, 1, 2, 3] as const)
        expect(
          WORN[extra].pieces.some((p) => p.layer?.[view] !== null && p.layer?.[view] !== undefined),
          `${extra} ${view}`,
        ).toBe(true);
  });

  test("the swing is bounded, settles when the walk stops, and is still under reduced motion", () => {
    for (let phase = 0; phase < 12; phase += 0.1)
      for (const view of ["front", "near", "far", "back"] as const)
        for (const hand of [false, true])
          expect(Math.abs(swingOf(motion({ phase }), view, hand, 1))).toBeLessThanOrEqual(SWING_MAX + 0.02);
    expect(Math.abs(swingOf(motion({ stride: 0 }), "near", true, 1))).toBeLessThan(0.03);
    expect(swingOf(motion({ stride: 0, t: 0 }), "near", true, 1)).toBe(0);
    expect(bounceOf(motion({ stride: 0 }))).toBe(0);
  });
});
