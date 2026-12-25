import type { Seat } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";
import type { Ground } from "./lobby-solids.ts";

/**
 * Two pieces of the real office that no row or table does (v2.48): the long curved desk of the desk hall and the
 * terrace beside the canteen. Where they stand, for the seats, the solids and the painters alike.
 *
 * This file imports only types, so lobby.ts and lobby-solids.ts can import it.
 */

/** The desk's far edge: a shallow bow over `x0` to `x1`, lowest in its middle, `sag` deep. */
export const CURVED_DESK = { x0: 670, x1: 1378, low: 480, sag: 90 } as const;
/** How deep a desk's top is and how high its front, as plaza-ui `DESK` draws every desk. */
const DESK_DEEP = 47;

export const curveTop = (x: number): number => {
  const { x0, x1, low, sag } = CURVED_DESK;
  const half = (x1 - x0) / 2;
  return low - sag * ((x - x0 - half) / half) ** 2;
};

/** Nine places along it, left to right: the seats that stood in the three rows on this side, with their ids. */
const PLACES = ["a4", "b4", "c4", "a5", "b5", "c5", "a6", "b6", "c6"] as const;
const PLACE_STEP = 78;
const placeX = (i: number) => 712 + i * PLACE_STEP;

export const CURVED_SEATS: readonly Seat[] = PLACES.map((id, i) => ({
  id: `desk-${id}`,
  x: placeX(i),
  // The chair is drawn up to its desk as far as in the rows.
  y: Math.round(curveTop(placeX(i))) - 4,
  kind: "desk",
  facing: "down",
}));

/** The anchor of place `id` for what stands `off` its middle on the desk (lobby-rooms.ts `DESK_CHAIR_RISE`): the top bows. */
export function curvedPlace(id: (typeof PLACES)[number], off = 0): { x: number; y: number } {
  const x = placeX(PLACES.indexOf(id));
  return { x, y: Math.round(curveTop(x + off)) + 58 };
}
/** The floor before the desk, left of place `id`: where its things are used from. */
export function curvedStand(id: (typeof PLACES)[number], left = 48): { x: number; y: number } {
  const x = curvedPlace(id).x - left;
  return { x, y: Math.round(curveTop(x)) + 63 };
}

/** The floor under the curved desk, in steps short enough to follow it. */
export const curvedDeskGround = (): Ground[] => {
  const { x0, x1 } = CURVED_DESK;
  const n = Math.round((x1 - x0) / 18);
  const step = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => {
    const x = x0 + i * step;
    return { x, y: curveTop(x + step / 2) + 14, w: step, h: DESK_DEEP - 21 };
  });
};

/**
 * The terrace beside the cafe: outside its glass wall at `x`, reached through the opening from `doorY0` to
 * `doorY1`. Four chairs stand round each table.
 */
export const TERRACE = { x: 1010, right: 1424, doorY0: 300, doorY1: 404 } as const;
export const TERRACE_TABLES = [
  { x: 1122, y: 200 },
  { x: 1290, y: 236 },
  { x: 1286, y: 420 },
  { x: 1112, y: 622 },
  { x: 1132, y: 460 },
] as const;
/** An umbrella whose foot stands at `x`, `y`, cranked from beside it. */
const umbrella = (id: string, x: number, y: number, stand: { x: number; y: number }): RoomObject => ({
  id,
  kind: "umbrella",
  label: "Umbrella",
  x: x - 10,
  y: y - 96,
  w: 20,
  h: 100,
  stand,
});
/** By the tables, between two chairs, so their shade falls on both. */
export const TERRACE_UMBRELLAS: readonly RoomObject[] = [
  umbrella("umbrella", 1258, 216, { x: 1222, y: 214 }),
  umbrella("umbrella-2", 1144, 602, { x: 1186, y: 600 }),
];
export const GARDEN_UMBRELLA = umbrella("umbrella", 290, 386, { x: 330, y: 384 });

export const TERRACE_SEATS: readonly Seat[] = TERRACE_TABLES.flatMap(({ x, y }, i): Seat[] => [
  { id: `terrace-${i + 1}n`, x, y: y - 33, kind: "chair", facing: "down" },
  { id: `terrace-${i + 1}w`, x: x - 38, y: y + 2, kind: "chair", facing: "right" },
  { id: `terrace-${i + 1}e`, x: x + 38, y: y + 2, kind: "chair", facing: "left" },
  { id: `terrace-${i + 1}s`, x, y: y + 34, kind: "chair", facing: "up" },
]);

export const terraceGround = (): Ground[] => [
  { x: TERRACE.x + 3, y: 80, w: 6, h: TERRACE.doorY0 - 80 },
  { x: TERRACE.x + 3, y: TERRACE.doorY1, w: 6, h: 706 - TERRACE.doorY1 },
  ...TERRACE_TABLES.map(({ x, y }) => ({ x: x - 20, y: y + 6, w: 40, h: 14 })),
];
