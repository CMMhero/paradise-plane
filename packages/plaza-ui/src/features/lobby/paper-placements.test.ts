import {
  isBlocked,
  isPaperStack,
  LOBBY_ROOMS,
  doorAt,
  objectNear,
  paperStackObjects,
  PAPER_BIND,
  roomById,
} from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { THING_ART } from "./room-art-props";

const rooms = LOBBY_ROOMS.filter((room) => room.objects.some(isPaperStack));
const inside = (walk: { minX: number; minY: number; maxX: number; maxY: number }, p: { x: number; y: number }) =>
  p.x >= walk.minX && p.x <= walk.maxX && p.y >= walk.minY && p.y <= walk.maxY;
const within = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const apart = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

test("the desks, tables and counters that hold stacks, and the room tables carry exactly them", () => {
  expect(rooms.map((room) => room.id).sort()).toEqual(["cafe", "library", "lounge", "meeting", "office", "pantry"]);
  for (const room of rooms) expect(room.objects.filter(isPaperStack)).toEqual(paperStackObjects(room.id));
  expect(paperStackObjects("gym")).toEqual([]);
});

test("every stack and its stand are inside the walkable area, off blocks and doors, and E picks the stack there", () => {
  for (const room of rooms)
    for (const stack of room.objects.filter(isPaperStack)) {
      const where = `${room.id}/${stack.id}`;
      expect(stack.bind, where).toBe(PAPER_BIND);
      expect(stack.w <= 24 && stack.h <= 24, `${where} stays a small prop`).toBe(true);
      for (const corner of [
        { x: stack.x, y: stack.y },
        { x: stack.x + stack.w, y: stack.y + stack.h },
      ]) {
        expect(corner.x >= 0 && corner.y >= 0, where).toBe(true);
        expect(corner.x <= room.size.width && corner.y <= room.size.height, where).toBe(true);
      }
      expect(inside(room.walk, stack.stand), `${where} stand in walk`).toBe(true);
      expect(isBlocked(room, stack.stand), `${where} stand blocked`).toBe(false);
      expect(doorAt(room, stack.stand), `${where} stand on a door`).toBeNull();
      expect(objectNear(room, stack.stand)?.id, where).toBe(stack.id);
      // A block is a thing people cannot walk through. A stack may lie wholly on one (the meeting
      // table is one) but never half on it, and its stand is never inside one (checked above).
      for (const block of room.blocks ?? [])
        expect(apart(stack, block) || within(stack, block), `${where} straddles a block`).toBe(true);
    }
});

test("stacks never sit on another small prop, a seat, or each other", () => {
  for (const room of rooms)
    for (const stack of room.objects.filter(isPaperStack))
      for (const other of room.objects) {
        // Big things (desks' wall screens, counters, aquariums) hold or sit behind small ones.
        if (other === stack || other.w > 200) continue;
        expect(apart(stack, other), `${room.id}/${stack.id} over ${other.id}`).toBe(true);
      }
});

test("every stack has its own id in its room and still art", () => {
  for (const room of rooms) {
    const ids = room.objects.map((o) => o.id);
    expect(new Set(ids).size, room.id).toBe(ids.length);
  }
  expect(THING_ART).toContain(PAPER_BIND);
  expect(roomById("office").objects.filter(isPaperStack).length).toBeGreaterThan(0);
});
