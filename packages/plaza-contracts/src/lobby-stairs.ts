import type { LobbyRoomId, RoomDoor } from "./lobby.ts";
import type { Point, WalkBlock } from "./lobby-motion.ts";

/**
 * The fire stairs (v2.48): one stairwell with a landing per floor of the lift, a fire door on each, and a way out
 * to the garage yard at the bottom (the room itself is lobby-stairwell.ts).
 *
 * A flight is a strip of ordinary floor between two landings: people walk on it with the same steps, prediction
 * and server as everywhere, a little slower (`STAIR_PACE`). So everybody sees the same climb, nothing extra is
 * sent, and someone who stops half way simply stands on a step. Since the ways in and out are doors, following,
 * the map, "walk to" and trains need to know nothing about stairs.
 *
 * This file imports only types, so lobby.ts and lobby-motion.ts can import it.
 */

export type Flight = {
  /** The middle of the strip at its lower and its upper landing. */
  foot: Point;
  end: Point;
  /** How far to either side of that people may walk. */
  half: number;
  steps: number;
};

/** Walking on stairs, against walking on the flat. */
export const STAIR_PACE = 0.55;

type WithStairs = { flights?: readonly Flight[] };

/** The flight `p` stands on, and how far up it (0 to 1), or null. */
export function flightAt(room: WithStairs, p: Point): { flight: Flight; k: number } | null {
  for (const flight of room.flights ?? []) {
    const { foot, end, half } = flight;
    const k = (foot.y - p.y) / (foot.y - end.y);
    if (k > 0 && k < 1 && Math.abs(p.x - foot.x) <= half) return { flight, k };
  }
  return null;
}

/** How fast people walk at `p`, as a share of their pace. */
export const paceAt = (room: WithStairs, p: Point): number => (flightAt(room, p) ? STAIR_PACE : 1);

/** Someone who comes back to a place on the stairs starts on the landing below or above, whichever is nearer. */
export function offStairs(room: WithStairs, p: Point): Point {
  const on = flightAt(room, p);
  if (!on) return p;
  const { foot, end } = on.flight;
  return on.k < 0.5 ? { x: foot.x, y: foot.y + 26 } : { x: end.x, y: end.y - 26 };
}

/** The rails: what keeps people on the stairs. */
const RAIL = 8;
export const flightBlocks = (flights: readonly Flight[] | undefined): WalkBlock[] =>
  (flights ?? []).flatMap(({ foot, end, half }) => {
    const [y, h] = [end.y, foot.y - end.y];
    return [
      { x: foot.x - half - RAIL, y, w: RAIL, h },
      { x: foot.x + half, y, w: RAIL, h },
    ];
  });

/** A fire door in the top wall, `w` wide from `x`. */
export const fireDoor = (to: LobbyRoomId, x: number, w: number, minY: number): RoomDoor => ({
  id: to,
  to,
  x,
  y: minY,
  w,
  h: 18,
  arrive: { x: x + w / 2, y: minY + 62 },
  facing: "down",
  kind: "fire",
});

// ---------------------------------------------------------------------------------------------
// The stairwell's plan
// ---------------------------------------------------------------------------------------------

/** A landing per floor, top floor first, and a flight between each two, now left, now right. */
export const WELL = { width: 440, landing: 104, flight: 150, top: 124 } as const;
export type WellFloor = { floor: "3" | "2" | "1" | "G"; room: LobbyRoomId; y: number };
export const WELL_FLOORS: readonly WellFloor[] = (
  [
    ["3", "rest"],
    ["2", "lounge"],
    ["1", "office"],
    ["G", "hallway"],
  ] as const
).map(([floor, room], i) => ({ floor, room, y: WELL.top + i * (WELL.landing + WELL.flight) }));
export const WELL_HEIGHT = WELL.top + 4 * WELL.landing + 3 * WELL.flight + 26;
export const WELL_FLIGHTS: readonly Flight[] = WELL_FLOORS.slice(0, 3).map(({ y }, i) => {
  const x = i % 2 === 0 ? 118 : WELL.width - 118;
  const top = y + WELL.landing;
  return { foot: { x, y: top + WELL.flight }, end: { x, y: top }, half: 44, steps: 13 };
});
/** Solid (lobby-solids.ts): the walls to either side of each flight. */
export const WELL_WALLS = WELL_FLIGHTS.flatMap(({ end, foot, half }) => {
  const [y, h] = [end.y + 17, foot.y - end.y - 3];
  return [
    { x: 19, y, w: end.x - half - 24, h },
    { x: end.x + half + 5, y, w: WELL.width - 24 - end.x - half, h },
  ];
});
