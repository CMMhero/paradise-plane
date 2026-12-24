import { LOBBY_ROOMS, type Seat } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { hasSeatFront, paintSeat, sofaJoin } from "./prop-seats";
import { recordingPaint, type PaintCall } from "./room-art-kit";

const sofa = (id: string, x: number, y: number, facing: Seat["facing"] = "down"): Seat => ({
  id,
  x,
  y,
  facing,
  kind: "sofa",
});
const FACINGS = ["up", "down", "left", "right"] as const;

/** What a painter covers, without its shadow. */
const cover = (calls: PaintCall[]) => {
  const solid = calls.filter((call) => call.op !== "contact" && call.op !== "glow");
  return {
    n: solid.length,
    x0: Math.min(...solid.map((c) => c.x)),
    x1: Math.max(...solid.map((c) => c.x + c.w)),
    y0: Math.min(...solid.map((c) => c.y)),
    y1: Math.max(...solid.map((c) => c.y + c.h)),
  };
};

describe("sofaJoin", () => {
  const row = [sofa("a", 100, 50), sofa("b", 156, 50), sofa("c", 212, 50)];

  test("the ends of a row keep their armrests, the middle has none", () => {
    expect(row.map((seat) => sofaJoin(row, seat))).toEqual([
      { before: null, after: 28 },
      { before: 28, after: 28 },
      { before: 28, after: null },
    ]);
  });

  test("a side sofa joins along its length", () => {
    const side = [sofa("a", 400, 272, "left"), sofa("b", 400, 326, "left")];
    expect(sofaJoin(side, side[0]!)).toEqual({ before: null, after: 27 });
  });

  test("armchairs apart, in another line or turned another way stand alone", () => {
    const alone = { before: null, after: null };
    const seat = sofa("a", 100, 50);
    for (const other of [sofa("b", 200, 50), sofa("b", 156, 60), sofa("b", 156, 50, "up")])
      expect(sofaJoin([seat, other], seat)).toEqual(alone);
  });
});

describe("paintSeat", () => {
  const rooms = LOBBY_ROOMS.filter((room) => room.id !== "musholla");

  test("every seat of every room is painted round its own point, whichever way it is turned", () => {
    for (const room of rooms)
      for (const seat of room.seats)
        for (const facing of FACINGS) {
          const calls: PaintCall[] = [];
          const turned = { ...seat, facing };
          if (!paintSeat(recordingPaint(calls), room, turned)) continue;
          const box = cover(calls);
          expect(box.n, `${room.id} ${seat.id} ${facing}`).toBeGreaterThanOrEqual(2);
          expect(box.x0).toBeGreaterThan(seat.x - 48);
          expect(box.x1).toBeLessThan(seat.x + 48);
          expect(box.y0).toBeGreaterThan(seat.y - 48);
          expect(box.y1).toBeLessThan(seat.y + 48);
        }
  });

  test("what covers a sitter starts below their head", () => {
    for (const room of rooms)
      for (const seat of room.seats) {
        const turned: Seat = { ...seat, facing: "up" };
        if (!hasSeatFront(room, turned)) continue;
        const calls: PaintCall[] = [];
        paintSeat(recordingPaint(calls), room, turned, "front");
        const box = cover(calls);
        expect(box.n, `${room.id} ${seat.id}`).toBeGreaterThan(0);
        expect(box.y0).toBeGreaterThan(seat.y - 18);
      }
  });

  test("a chair seen from the front or the side covers nobody", () => {
    for (const room of rooms)
      for (const seat of room.seats)
        for (const facing of ["down", "left", "right"] as const) {
          const turned = { ...seat, facing };
          expect(hasSeatFront(room, turned)).toBe(false);
          const calls: PaintCall[] = [];
          paintSeat(recordingPaint(calls), room, turned, "front");
          expect(calls).toEqual([]);
        }
  });
});
