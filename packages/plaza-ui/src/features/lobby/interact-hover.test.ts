import { roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { doorBox, HOVER_KEEP_PX, hoverHits, pickHover, stepHover, type GapTo, type HoverHit } from "./interact-hover";
import { objectTarget } from "./interact-targets";

const pantry = roomById("pantry");
const coffee = pantry.objects.find((object) => object.id === "coffee")!;
const target = objectTarget(coffee);
const hit = (id: string, gap: number, z = 0): HoverHit => ({ id, gap, z, target });

/** Boxes for silhouettes: 0 inside. */
const boxes: GapTo = (item, p, max) => {
  if ("door" in item) {
    const [x0, y0, x1, y1] = doorBox(pantry, item.door);
    return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 ? 0 : null;
  }
  const b = "object" in item ? item.object : { x: item.seat.x - 16, y: item.seat.y - 16, w: 32, h: 32 };
  const gap = Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
  return gap <= max ? gap : null;
};
const input = { room: pantry, self: { x: 480, y: 560 }, people: [], pets: [], taken: new Set<string>(), seat: null };
const over = (p: { x: number; y: number }, more: Partial<Parameters<typeof hoverHits>[0]> = {}) =>
  pickHover(hoverHits({ ...input, ...more }, p, 1, boxes), null)?.id ?? null;

describe("what the pointer is on", () => {
  const middle = { x: coffee.x + coffee.w / 2, y: coffee.y + coffee.h / 2 };
  test("things, seats and doors anywhere in the room; bare floor is nothing", () => {
    expect(over(middle)).toBe("object:coffee");
    const seat = pantry.seats[0]!;
    expect(over(seat)).toBe(`seat:${seat.id}`);
    expect(over(seat, { taken: new Set([seat.id]) })).not.toBe(`seat:${seat.id}`);
    for (const door of pantry.doors) {
      const [x0, y0, x1, y1] = doorBox(pantry, door);
      expect(over({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 })).toBe(`door:${door.id}`);
    }
    expect(over({ x: 480, y: 540 })).toBeNull();
  });

  test("whoever stands in front is on top; you are not something to use, and hide what is behind you", () => {
    const pos = { x: middle.x, y: middle.y + 10 };
    const budi = { sub: "budi", name: "Budi", pos };
    expect(over(middle, { people: [budi] })).toBe("person:budi");
    expect(over(middle, { people: [{ ...budi, isYou: true }] })).toBe("self");
    const front = { sub: "ani", name: "Ani", pos: { x: pos.x, y: pos.y + 8 } };
    expect(over(middle, { people: [front, budi] })).toBe("person:ani");
    expect(over({ x: 480, y: 540 }, { pets: [{ id: "cat", name: "Miso", x: 480, y: 545 }] })).toBe("pet:cat");
  });

  test("your own seat offers its computer when it has one, else nothing", () => {
    const seat = pantry.seats[0]!;
    const taken = new Set([seat.id]);
    expect(over(seat, { seat, taken })).toBe("self");
    expect(over(seat, { seat, taken, computer: "Use the computer" })).toBe("computer");
  });
});

describe("holding on at a border", () => {
  test("a pointer trembling between two neighbours does not switch back and forth", () => {
    let held: string | null = "a";
    const seen: string[] = [];
    for (let i = 0; i < 20; i++) {
      // One pixel onto b, one pixel back onto a.
      const hits = i % 2 ? [hit("a", 0, 1), hit("b", 1, 2)] : [hit("a", 1, 1), hit("b", 0, 2)];
      held = pickHover(hits, held)!.id;
      seen.push(held);
    }
    expect(new Set(seen)).toEqual(new Set(["b"]));
    expect(pickHover([hit("a", 0, 1), hit("b", 5, 2)], "b")!.id).toBe("a");
  });
  test("what is on top wins at once; alone, a thing is kept a little past its margin", () => {
    expect(pickHover([hit("table", 0, 1), hit("mug", 0, 3)], "table")!.id).toBe("mug");
    expect(pickHover([hit("a", HOVER_KEEP_PX - 1)], "a")!.id).toBe("a");
    expect(pickHover([hit("a", HOVER_KEEP_PX - 1)], null)).toBeNull();
    expect(pickHover([hit("a", 3), hit("b", 2)], "a")!.id).toBe("a");
  });
});

describe("while the mouse is still", () => {
  const frame = { hits: [hit("a", 0)], fresh: false, walked: false, near: () => false };
  test("the room sliding under it lights nothing new; what it was put on stays while it is there", () => {
    expect(stepHover(null, frame).on).toBeNull();
    expect(stepHover(null, { ...frame, fresh: true }).on?.id).toBe("a");
    // Someone walks past in front of what it is on.
    expect(stepHover("a", { ...frame, hits: [hit("a", 0), hit("person", 0, 9)] }).on?.id).toBe("a");
    expect(stepHover("a", { ...frame, hits: [hit("b", 0)] }).on).toBeNull();
  });
  test("after walking with the keys it counts only in reach, and comes back when the mouse moves", () => {
    expect(stepHover("a", { ...frame, walked: true }).on).toBeNull();
    expect(stepHover("a", { ...frame, walked: true, near: (id) => id === "a" }).on?.id).toBe("a");
    expect(stepHover("a", { ...frame, walked: true, fresh: true }).on?.id).toBe("a");
  });
});
