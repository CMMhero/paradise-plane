import { LOBBY_ROOMS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { doorTarget, objectTarget, seatTarget } from "./interact-targets";
import { drawThingOutline, gapToItem } from "./thing-outline";

const fakeCtx = () => {
  const calls: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, name: string) => () => void calls.push(name),
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
};
const room = LOBBY_ROOMS[0]!;
const args = { room, accent: "#f00", k: 2, dpr: 1 };

// Without a canvas (here) nothing can be painted: a thing goes by its box.
describe("without a canvas", () => {
  test("nothing is drawn", () => {
    for (const target of [null, seatTarget(room.seats[0]!), doorTarget(room.doors[0]!, { x: 0, y: 0 })]) {
      const { ctx, calls } = fakeCtx();
      drawThingOutline(ctx, { ...args, target });
      expect(calls).toEqual([]);
    }
  });

  test("the pointer is on a thing's box and off it past its reach", () => {
    const gap = gapToItem(room);
    const { object } = objectTarget(room.objects[0]!) as { object: (typeof room.objects)[number] };
    expect(gap({ object }, { x: object.x + 1, y: object.y + 1 }, 6)).toBe(0);
    expect(gap({ object }, { x: object.x - 4, y: object.y + 1 }, 6)).toBe(4);
    expect(gap({ object }, { x: object.x - 9, y: object.y + 1 }, 6)).toBeNull();
    expect(gap({ object }, { x: object.x - 900, y: object.y }, 6)).toBeNull();
  });
});
