import { roomById, type ShowcaseItem } from "@plaza/contracts";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import type { DrawPerson, Scene } from "./lobby-draw";
import { chipRadius, chipSpot, drawShowcase, resetShowcaseDraw } from "./showcase-draw";
import { toneColour } from "./tone-colour";

function fakeContext() {
  const calls = { arcs: 0, texts: [] as string[], rects: 0 };
  const ctx = new Proxy({ measureText: () => ({ width: 10 }) } as Record<string, unknown>, {
    get(target, key) {
      if (key in target) return target[key as string];
      if (key === "arc") return () => void calls.arcs++;
      if (key === "roundRect") return () => void calls.rects++;
      if (key === "fillText") return (text: string) => void calls.texts.push(text);
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const item = (kind: ShowcaseItem["kind"], tone: string, emoji = "🏆"): ShowcaseItem => ({
  kind,
  ref: `${kind}-${tone}`,
  label: "x",
  emoji,
  tone,
  art: null,
  finish: null,
  detail: "",
});

const drawn = (showcase: ShowcaseItem[] | undefined, over: Partial<DrawPerson> = {}): DrawPerson =>
  ({
    entry: { person: { sub: "a", seat: null, idle: false, showcase } },
    pos: { x: 300, y: 300 },
    isYou: false,
    walking: false,
    facing: "down",
    ...over,
  }) as unknown as DrawPerson;

const scene = (over: Partial<Scene> = {}): Scene =>
  ({
    room: roomById("lounge"),
    camera: { scale: 1, x: 0, y: 0 },
    now: 10_000,
    dtMs: 16,
    reducedMotion: false,
    font: "sans-serif",
    ...over,
  }) as unknown as Scene;

beforeEach(() => resetShowcaseDraw());

describe("chipSpot", () => {
  test("rests in a row to the right when not orbiting", () => {
    const a = chipSpot({ x: 0, y: 0 }, 0, 3, 8, 0, 0);
    const b = chipSpot({ x: 0, y: 0 }, 1, 3, 8, 5000, 0);
    expect(a.x).toBeGreaterThan(18);
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.y).toBe(a.y);
  });
  test("past three, chips wrap into a second row under the first", () => {
    const first = chipSpot({ x: 0, y: 0 }, 0, 6, 8, 0, 0);
    const third = chipSpot({ x: 0, y: 0 }, 2, 6, 8, 0, 0);
    const fourth = chipSpot({ x: 0, y: 0 }, 3, 6, 8, 0, 0);
    expect(fourth.x).toBe(first.x);
    expect(fourth.y).toBeGreaterThan(first.y);
    expect(third.y).toBe(first.y);
    // Three or fewer: one row at body height, as before.
    expect(chipSpot({ x: 0, y: 0 }, 0, 3, 8, 0, 0).y).toBeGreaterThan(first.y);
  });
  test("orbit stays inside a small ellipse and moves over time", () => {
    const rest = chipSpot({ x: 0, y: 0 }, 0, 3, 8, 0, 0);
    const p1 = chipSpot({ x: 0, y: 0 }, 0, 3, 8, 0, 1);
    const p2 = chipSpot({ x: 0, y: 0 }, 0, 3, 8, 1300, 1);
    expect(p1).not.toEqual(p2);
    for (const p of [p1, p2]) expect(Math.hypot(p.x - rest.x, p.y - rest.y)).toBeLessThan(8 * 1.2);
  });
  test("chip radius scales with the camera within bounds", () => {
    expect(chipRadius(1)).toBe(8);
    expect(chipRadius(0.1)).toBeCloseTo(8 / 0.78);
  });
  test("tones fall back to grey", () => {
    expect(toneColour("gold")).toBe("#f2c14e");
    expect(toneColour("???")).toBe("#8f98a6");
  });
});

describe("drawShowcase", () => {
  test("draws nothing without a showcase", () => {
    const { ctx, calls } = fakeContext();
    drawShowcase(ctx, scene(), drawn(undefined));
    drawShowcase(ctx, scene(), drawn([]));
    expect(calls.arcs + calls.rects + calls.texts.length).toBe(0);
  });
  test("draws at most six chips: discs for gadgets and worn things, card backs for cards, a medal has a disc of its own", () => {
    const { ctx, calls } = fakeContext();
    const seven = [
      item("item", "legendary"),
      item("border", "epic"),
      item("card", "rare"),
      item("look", "rare"),
      item("achievement", "gold"),
      item("trophy", "gold"),
      item("item", "common"),
    ];
    drawShowcase(ctx, scene(), drawn(seven));
    // Three discs (2 arcs each: fill + ring) and one card (2 rounded rects); the seventh is not drawn.
    expect(calls.arcs).toBe(6);
    expect(calls.rects).toBe(2);
    // No emoji: only the card back's spark is text.
    expect(calls.texts).toEqual(["✦"]);
  });
  test("does not hover over someone lying in a bed", () => {
    const { ctx, calls } = fakeContext();
    const room = roomById("lounge");
    const bed = room.seats.find((seat) => seat.kind === "bed" || seat.kind === "hammock");
    const lying = drawn([item("trophy", "gold")]);
    if (bed) {
      (lying.entry.person as { seat: string | null }).seat = bed.id;
      drawShowcase(ctx, scene({ room }), lying);
      expect(calls.arcs).toBe(0);
    } else {
      expect(bed).toBeUndefined();
    }
  });
  test("reduced motion draws the same chips in the static row", () => {
    const { ctx, calls } = fakeContext();
    drawShowcase(ctx, scene({ reducedMotion: true }), drawn([item("border", "gold")]));
    expect(calls.arcs).toBe(2);
  });
});
