import { readdirSync, readFileSync } from "node:fs";
import { groundOf, LOBBY_ROOMS, SOLE, type Ground, type LobbyRoomDef } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { mascotsIn } from "./mascots";
import { paintItem, greensOf, lightPlan, roomFootprints } from "./room-art";
import { recordingPaint, type PaintCall } from "./room-art-kit";

/** What the painters draw against what is solid (contracts `lobby-solids.ts`). */

type Box = { x: number; y: number; w: number; h: number };
const meets = (a: Box, b: Box, by = 0) =>
  a.x < b.x + b.w + by && b.x < a.x + a.w + by && a.y < b.y + b.h + by && b.y < a.y + a.h + by;
const label = (room: LobbyRoomDef, b: Box) => `${room.id} ${[b.x, b.y, b.w, b.h].map(Math.round).join(",")}`;
/** Where shoes can be: above it is wall, and what hangs there. */
const onFloor = (room: LobbyRoomDef, b: Box) =>
  b.y + b.h > room.walk.minY + SOLE && b.x < room.walk.maxX && b.x + b.w > room.walk.minX;

/** Drawn over the floor, but not standing where it is drawn. */
const NOT_THERE: Readonly<Record<string, string>> = {
  "hallway 1866,176,34,13": "a restroom's sign, on the wall",
  "hallway 1866,556,34,13": "a restroom's sign, on the wall",
  "cafe 66,96,42,14": "the coffee machine, on the counter",
  "garden 1490,282,76,24": "the golf card's board, high on a post that is solid",
  "office 1176,256,48,20": "the console, on its desk",
  "training 436,152,84,70": "the flip chart, on legs that are solid",
  "training 758,148,88,76": "the doodle board, on legs that are solid",
  "meeting 200,154,84,70": "the flip chart, on legs that are solid",
  "meeting-valve 168,154,84,70": "the flip chart, on legs that are solid",
  "meeting-pipe 580,154,84,70": "the flip chart, on legs that are solid",
  "gym 380,164,60,52": "a treadmill's belt, to walk on",
  "gym 470,164,60,52": "a treadmill's belt, to walk on",
  "gym 560,164,60,52": "a treadmill's belt, to walk on",
  "server 112,484,56,22": "the console, on its desk",
  "archive 860,197,52,13": "the index's screen, on its desk",
};

describe("drawn and solid agree", () => {
  test("whatever throws a shadow on the floor is solid, or says why not", () => {
    const missing = LOBBY_ROOMS.flatMap((room) => {
      const ground = groundOf(room);
      return lightPlan(room)
        .casters.map((caster) => caster.base)
        .filter((base) => onFloor(room, base) && !ground.some((g) => meets(g, base, 0.5)))
        .map((base) => label(room, base));
    });
    expect(missing.filter((one) => !(one in NOT_THERE))).toEqual([]);
    expect(Object.keys(NOT_THERE).filter((one) => !missing.includes(one))).toEqual([]);
  });

  test("every plant and tree stands on its pot or trunk", () => {
    for (const room of LOBBY_ROOMS) {
      const ground = groundOf(room);
      for (const mark of greensOf(room)) {
        // Flowers in their beds, green on walls and sprigs in hedges have no foot of their own.
        if (/^(flowers|climber|sprig|palm|parasol)/.test(mark.kind)) continue;
        const root = { x: mark.x - 4, y: mark.y - 4, w: 8, h: 34 };
        expect(
          ground.some((g) => meets(g, root)),
          `${room.id} ${mark.kind} ${mark.x},${mark.y}`,
        ).toBe(true);
      }
    }
  });

  test("nothing is solid beyond what is drawn there", () => {
    for (const room of LOBBY_ROOMS) {
      // The garage's vehicles are painted live (vehicles.ts); vehicles.test.ts holds them to their blocks.
      if (room.id === "garage") continue;
      const drawn: Box[] = [...roomFootprints(room), ...lightPlan(room).casters.flatMap((c) => [c.box, c.base])];
      // Pipo is painted live, among the people (mascots.ts).
      drawn.push(...mascotsIn(room).map((m) => ({ x: m.x - 12, y: m.y - 40, w: 24, h: 42 })));
      for (const g of groundOf(room)) {
        // Behind the reception desk is the staff's side, closed to everybody else.
        if (!onFloor(room, g) || (room.id === "hallway" && g.w > 300)) continue;
        expect(beyond(g, drawn), label(room, g)).toBeLessThanOrEqual(10);
      }
    }
  });

  /** How far `g` sticks out of the things drawn over it; a floor or a rug under it is no thing. */
  function beyond(g: Ground, drawn: readonly Box[]): number {
    const near = drawn.filter((b) => meets(b, g) && b.w <= g.w + 90 && b.h <= g.h + 150);
    if (near.length === 0) return Infinity;
    return Math.max(
      Math.min(...near.map((b) => b.x)) - g.x,
      Math.min(...near.map((b) => b.y)) - g.y,
      g.x + g.w - Math.max(...near.map((b) => b.x + b.w)),
      g.y + g.h - Math.max(...near.map((b) => b.y + b.h)),
    );
  }
});

describe("what looks like a seat is one", () => {
  test("chairs, stools, benches, sofas, beds and hammocks are painted for seats only", () => {
    const seatPainter = /\b(taskChair|trainingChair|shellChair|stool|parkBench|sofaSeat|beanBag|bed|hammock)\(p, /g;
    const strays = readdirSync(import.meta.dirname)
      .filter((file) => /^(room-art|prop)-.*\.ts$/.test(file) && !file.includes(".test."))
      .flatMap((file) => {
        const source = readFileSync(`${import.meta.dirname}/${file}`, "utf8");
        // The painters of seats themselves, and the receptionist's own chair: her side of the desk is closed.
        if (file === "prop-seats.ts" || file === "prop-reception.ts") return [];
        const own = source.indexOf("export function paintWorldSeat");
        return [...source.matchAll(seatPainter)]
          .filter((m) => own < 0 || m.index < own)
          .filter((m) => !source.slice(0, m.index).endsWith("function "))
          .map((m) => `${file}: ${m[0]}`);
      });
    expect(strays).toEqual([]);
  });

  test("every solid seat is painted by itself, so it can be outlined", () => {
    for (const room of LOBBY_ROOMS)
      for (const seat of room.seats) {
        if (seat.id.startsWith("rug-") || ["podium", "stall", "urinal"].includes(seat.kind)) continue;
        const calls: PaintCall[] = [];
        paintItem(recordingPaint(calls), room, { seat });
        expect(calls.length, `${room.id} ${seat.id}`).toBeGreaterThan(2);
      }
  });
});
