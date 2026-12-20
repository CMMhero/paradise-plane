import { SEASON_IDS } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { drawPet, drawPetOverlays, drawPetsUntil } from "./pets-draw";
import type { PetDraw, PetFrame } from "./pets-layer";
import { petAccessory, ROOM_PETS, type PetPose } from "./pets";

/** A context that accepts every call and counts fills. */
function fakeContext() {
  const calls = { fills: 0 };
  const ctx = new Proxy({ calls, measureText: () => ({ width: 20 }) } as Record<string, unknown>, {
    get(target, key) {
      if (key in target) return target[key as string];
      if (key === "fillRect" || key === "fill") return () => void calls.fills++;
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return ctx as unknown as CanvasRenderingContext2D & { calls: typeof calls };
}

const POSES: PetPose[] = ["stand", "walk", "run", "sit", "groom", "sleep", "play", "sniff"];
const draw = (over: Partial<PetDraw>): PetDraw => ({
  pet: ROOM_PETS[0]!,
  x: 100,
  y: 100,
  facing: "right",
  pose: "sit",
  phase: 500,
  ball: "none",
  ballX: 0,
  ballY: 0,
  heart: -1,
  refused: false,
  tag: false,
  near: false,
  visible: true,
  ...over,
});

test("every pet draws in every pose, facing and season without throwing", () => {
  for (const pet of ROOM_PETS)
    for (const pose of POSES)
      for (const facing of ["up", "down", "left", "right"] as const)
        for (const season of [null, ...SEASON_IDS]) {
          const ctx = fakeContext();
          drawPet(
            ctx,
            draw({ pet, pose, facing, ball: pose === "run" ? "carried" : "none" }),
            { accessory: petAccessory(season), reducedMotion: false },
            "#000",
          );
          expect(ctx.calls.fills, `${pet.id} ${pose} ${facing}`).toBeGreaterThan(4);
        }
});

test("drawPetsUntil stops at maxY and skips pets off screen", () => {
  const items = [draw({ y: 10 }), draw({ y: 20, visible: false }), draw({ y: 30 })];
  const frame: PetFrame = { items, cushions: [], accessory: null, reducedMotion: false };
  const ctx = fakeContext();
  expect(drawPetsUntil(ctx, frame, 0, 25, "#000")).toBe(2);
  expect(drawPetsUntil(ctx, frame, 2, Infinity, "#000")).toBe(3);
});

test("overlays draw hearts, snubs, z's and names", () => {
  const frame: PetFrame = {
    items: [draw({ heart: 0.5, tag: true }), draw({ refused: true, tag: true }), draw({ pose: "sleep" })],
    cushions: [],
    accessory: null,
    reducedMotion: true,
  };
  const ctx = fakeContext();
  drawPetOverlays(ctx, frame, { camera: { scale: 1, x: 0, y: 0 }, dpr: 1, font: "sans-serif", now: 0 });
  expect(ctx.calls.fills).toBeGreaterThan(3);
});

test("motion maths: wag, curl, flicks and breath are smooth, bounded and still at phase 0", async () => {
  const { breath, curlCurve, earFlick, gaitAngle, wagCurve } = await import("./pets-draw");
  for (const f of [(t: number) => wagCurve(t, true), (t: number) => wagCurve(t, false), curlCurve]) {
    expect(f(0)).toBe(0);
    for (let t = 1; t < 10_000; t += 13) {
      expect(Math.abs(f(t))).toBeLessThanOrEqual(1);
      expect(Math.abs(f(t + 13) - f(t))).toBeLessThan(0.3);
    }
  }
  // Excited dogs wag faster: more zero crossings in the same time.
  const crossings = (excited: boolean) => {
    let n = 0;
    for (let t = 1; t < 5_000; t += 5) if (Math.sign(wagCurve(t, excited)) !== Math.sign(wagCurve(t + 5, excited))) n++;
    return n;
  };
  expect(crossings(true)).toBeGreaterThan(crossings(false));
  // An ear flicks briefly every few seconds, then rests.
  let flicking = 0;
  for (let t = 1; t < 42_000; t += 10) if (earFlick(t) > 0) flicking++;
  expect(flicking).toBeGreaterThan(50);
  expect(flicking).toBeLessThan(600);
  expect(earFlick(0)).toBe(0);
  expect(breath(0, "sleep")).toBe(0);
  expect(gaitAngle(1000, true, false)).toBeGreaterThan(gaitAngle(1000, false, false));
});

test("drawing a pet with a look and reduced motion still draws", () => {
  const ctx = fakeContext();
  drawPet(ctx, draw({ look: 1, facing: "left", pose: "sit" }), { accessory: null, reducedMotion: true }, "#000");
  expect(ctx.calls.fills).toBeGreaterThan(4);
});
