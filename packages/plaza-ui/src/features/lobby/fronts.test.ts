import { AVATAR_RADIUS, groundOf, isBlocked, LOBBY_ROOMS, roomById, SOLE } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { DECOR_FRONTS, frontsOf, hiddenShare } from "./fronts";
import { roomFootprints } from "./room-art";

/** What people go behind (fronts.ts), against what is painted and what is solid. */

describe("fronts", () => {
  test("racks, trees, boards and shelves are among them; what is against the wall is not", () => {
    const ids = (room: Parameters<typeof roomById>[0]) => frontsOf(roomById(room)).map((f) => f.object?.id ?? "decor");
    expect(ids("warehouse").filter((id) => id.startsWith("rack-"))).toHaveLength(6);
    expect(ids("server").filter((id) => id.startsWith("rack-"))).toHaveLength(8);
    expect(ids("gym")).toContain("locker");
    expect(ids("garage")).toContain("carlift");
    expect(ids("training")).toContain("whiteboard");
    expect(ids("pantry")).not.toContain("vending");
    expect(ids("pantry")).not.toContain("fridge");
  });

  test("what is listed of the decor is painted there, stands on the floor and can be got behind", () => {
    for (const room of LOBBY_ROOMS) {
      const painted = roomFootprints(room).filter((c) => c.op !== "contact" && c.op !== "shadow");
      const fronts = frontsOf(room);
      for (const [x, y, w, h] of DECOR_FRONTS[room.id] ?? []) {
        const name = `${room.id} ${x},${y}`;
        expect(
          fronts.some((f) => f.box.x === x && f.box.y === y),
          name,
        ).toBe(true);
        const inside = painted.filter(
          (c) => c.x >= x - 6 && c.y >= y - 6 && c.x + c.w <= x + w + 6 && c.y + c.h <= y + h + 6,
        );
        expect(inside.length, name).toBeGreaterThan(0);
        // It fills its box from top to bottom, or it was moved.
        expect(Math.min(...inside.map((c) => c.y)) - y, name).toBeLessThan(Math.max(26, h * 0.5));
        expect(y + h - Math.max(...inside.map((c) => c.y + c.h)), name).toBeLessThan(26);
      }
    }
  });

  test("whoever is stopped in front of a thing is in front of it, whoever is behind it behind", () => {
    for (const room of LOBBY_ROOMS)
      for (const f of frontsOf(room)) {
        const at = f.object ? f.object.x + f.object.w / 2 : f.box.x + f.box.w / 2;
        const under = groundOf(room).filter((g) => at > g.x && at < g.x + g.w && f.depth > g.y && f.depth < g.y + g.h);
        for (const g of under) {
          if (!isBlocked(room, { x: at, y: g.y - SOLE - 1 })) expect(g.y - 1).toBeLessThan(f.depth);
          expect(g.y + g.h + 1).toBeGreaterThan(f.depth);
        }
      }
  });

  test("how much of a body is hidden: none beside it, half behind a low wall, all behind a high one", () => {
    const box = { x: 100, y: 100, w: 80, h: 100 };
    const grid = new Uint8Array(40 * 50).fill(1);
    expect(hiddenShare(grid, box, 140, 170)).toBe(1);
    expect(hiddenShare(grid, box, 140, 126)).toBeGreaterThan(0.35);
    expect(hiddenShare(grid, box, 140, 126)).toBeLessThan(0.65);
    expect(hiddenShare(grid, box, 100 - AVATAR_RADIUS, 170)).toBe(0);
    expect(hiddenShare(new Uint8Array(2_000), box, 140, 170)).toBe(0);
  });
});
