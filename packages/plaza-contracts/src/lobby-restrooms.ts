import type { LobbyRoomDef, Seat } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";
import { lightSwitch, sideDoor, thing } from "./lobby-rooms.ts";

/**
 * The restrooms (v2.48): two small rooms off the lobby's right wall, Men and Women, side by side.
 *
 * - A stall and a urinal are seats (`stall`, `urinal`): the server already gives a seat to one person, the
 *   first to claim it, and frees it when they walk off, leave or lose their connection. The seat's spot is the
 *   floor in front; plaza-ui `world-restroom.ts` draws them inside, behind the door.
 * - Sinks, dryers and the rest are objects like any other. The paper towels are a `toggle`, so whether
 *   someone refilled them is the room's own shared state.
 * - Anyone may enter either room. Nobody's gender is asked, guessed or stored.
 *
 * `PRIVATE_ROOMS` is the rule for all of it: no camera shows these rooms, no picture or clip is taken there,
 * nothing about a visit is counted, saved or logged by name, and the online list only says "Away for a moment".
 *
 * This file imports only types from lobby.ts, so lobby.ts can import it.
 */

export const RESTROOM_IDS = ["restroom-men", "restroom-women"] as const;
export type RestroomId = (typeof RESTROOM_IDS)[number];

/** Rooms nobody looks into from outside. */
export const PRIVATE_ROOMS: readonly string[] = RESTROOM_IDS;
export const privateRoom = (room: string): boolean => PRIVATE_ROOMS.includes(room);
/** All anyone outside is told about someone in a private room. */
export const PRIVATE_LINE = "Away for a moment";
/** The room a visitor of a private room is listed under: the one it opens off. */
export const PRIVATE_LISTED_IN = "hallway";

/** A stall or a urinal: taken like a seat, but never offered as a place to sit. */
export const isStallSeat = (seat: Pick<Seat, "kind"> | null | undefined): boolean => seat?.kind === "stall";
export const isPrivateSeat = (seat: Pick<Seat, "kind"> | null | undefined): boolean =>
  seat?.kind === "stall" || seat?.kind === "urinal";

const HEIGHT = 380;
const walkOf = (width: number) => ({ minX: 34, minY: 124, maxX: width - 34, maxY: HEIGHT - 26 });

/** The long counter with its three basins, under the mirror. */
export const SINK_COUNTER = { x: 70, y: 84, w: 240 } as const;
export const SINK_XS = [110, 190, 270] as const;
/** Between the counter and the dryer: the wall mirror's box. */
const MIRROR = [70, 12, 240, 58] as const;

/** A stall: its left partition's `x`, and how wide. The last one is the wide one with a grab bar. */
export type StallBox = { x: number; w: number; wide: boolean };
/** From the wall to the doors. `sill` is the lower edge of the doors; the gap under it shows the feet. */
export const STALL_DEPTH = { back: 98, top: 100, sill: 184, front: 196 } as const;
const stalls = (x: number, count: number): StallBox[] =>
  Array.from({ length: count }, (_, i) => ({ x: x + i * 72, w: i === count - 1 ? 108 : 72, wide: i === count - 1 }));

export type RestroomPlan = {
  stalls: readonly StallBox[];
  /** Urinals, by centre. */
  urinals: readonly number[];
  /** The dressing corner, or null. */
  vanity: { x: number; w: number; stools: readonly number[] } | null;
  /** The fold-down changing table's left edge. */
  changing: number;
  width: number;
};
export const RESTROOM_PLANS: Readonly<Record<RestroomId, RestroomPlan>> = {
  "restroom-men": {
    stalls: stalls(664, 3),
    urinals: [456, 520, 584],
    vanity: null,
    changing: 956,
    width: 1088,
  },
  "restroom-women": {
    stalls: stalls(440, 5),
    urinals: [],
    vanity: { x: 862, w: 150, stools: [900, 974] },
    changing: 1034,
    width: 1152,
  },
};
/** Mopped a moment ago: whoever walks through slips a little (plaza-ui). The sign stands beside it. */
export const WET_FLOOR = { x: 540, y: 290, rx: 58, ry: 18 } as const;

export const stallObjectId = (seat: string): string => `door-${seat}`;
/** The seat a stall's door or a urinal's bowl belongs to. */
export const stallSeatId = (object: string): string => object.replace(/^(door|bowl)-/, "");

/**
 * Half an hour at a time the paper towels are out, about once in ten. A refill (the toggle) lasts as long.
 * Worked out from the clock, so everyone sees the same without anything being stored.
 */
export const TOWEL_SPAN_MS = 30 * 60_000;
export function towelsOut(room: string, now: number): boolean {
  const span = Math.floor(now / TOWEL_SPAN_MS);
  let h = 2166136261;
  for (const ch of `${room}:${span}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  return (h >>> 0) % 10 === 0;
}

function restroom(id: RestroomId, name: string, emoji: string, blurb: string): LobbyRoomDef {
  const plan = RESTROOM_PLANS[id];
  const walk = walkOf(plan.width);
  const { back, front } = STALL_DEPTH;
  const middle = (box: StallBox) => box.x + box.w / 2;
  const first = plan.stalls[0]!;
  const last = plan.stalls[plan.stalls.length - 1]!;
  const objects: RoomObject[] = [
    ...SINK_XS.map((x, i) => thing("prop", "sink", "Sink", [x - 22, 78, 44, 74], { x, y: 170 }, `sink-${i + 1}`)),
    thing("prop", "mirror", "Mirror", MIRROR, { x: 150, y: 170 }),
    thing("prop", "bathduck", "Rubber duck", [222, 82, 14, 12], { x: 230, y: 176 }),
    thing("prop", "handdryer", "Hand dryer", [330, 44, 30, 32], { x: 345, y: 190 }),
    thing("toggle", "papertowel", "Paper towels", [376, 40, 26, 36], { x: 392, y: 190 }),
    ...plan.stalls.map((box, i) =>
      thing(
        "prop",
        "stalldoor",
        `Stall ${i + 1}`,
        [box.x, back, box.w, front - back],
        { x: middle(box), y: 232 },
        stallObjectId(`stall-${i + 1}`),
      ),
    ),
    // Only to be pointed at: using one takes its seat.
    ...plan.urinals.map((x, i) =>
      thing("prop", "urinal", "Urinal", [x - 14, 40, 28, 62], { x, y: 158 }, `bowl-urinal-${i + 1}`),
    ),
    thing("prop", "changingtable", "Changing table", [plan.changing, 40, 70, 46], { x: plan.changing + 35, y: 190 }),
    // The vanity's own mirror; whoever sits at it sees themself.
    ...(plan.vanity
      ? [
          thing(
            "prop",
            "mirror",
            "Vanity mirror",
            [plan.vanity.x + 10, 12, plan.vanity.w - 20, 58],
            { x: plan.vanity.x + 75, y: 196 },
            "mirror-2",
          ),
        ]
      : []),
    lightSwitch(48, { x: 70, y: 176 }),
  ];
  return {
    id,
    name,
    emoji,
    blurb,
    capacity: 12,
    layout: 1,
    size: { width: plan.width, height: HEIGHT },
    walk,
    spawn: { x: 100, y: 226, w: 100, h: 60 },
    doors: [sideDoor("hallway", "left", walk, 206, 110)],
    seats: [
      ...plan.stalls.map((box, i): Seat => ({
        id: `stall-${i + 1}`,
        x: middle(box),
        y: 214,
        kind: "stall",
        facing: "down",
      })),
      ...plan.urinals.map((x, i): Seat => ({ id: `urinal-${i + 1}`, x, y: 158, kind: "urinal", facing: "up" })),
      ...(plan.vanity?.stools ?? []).map((x, i): Seat => ({
        id: `vanity-${i + 1}`,
        x,
        y: 168,
        kind: "stool",
        facing: "up",
      })),
    ],
    areas: [],
    objects,
    blocks: [
      { x: SINK_COUNTER.x, y: 124, w: SINK_COUNTER.w, h: 12 },
      { x: first.x, y: 124, w: last.x + last.w - first.x, h: front + 2 - 124 },
      ...(plan.vanity ? [{ x: plan.vanity.x, y: 124, w: plan.vanity.w, h: 12 }] : []),
    ],
    pomodoro: false,
  };
}

export const RESTROOM_ROOMS: readonly LobbyRoomDef[] = [
  restroom("restroom-men", "Men's Restroom", "🚹", "Toilets, sinks and mirrors, off the lobby's right wall."),
  restroom(
    "restroom-women",
    "Women's Restroom",
    "🚺",
    "Toilets, sinks and a vanity corner, off the lobby's right wall.",
  ),
];
