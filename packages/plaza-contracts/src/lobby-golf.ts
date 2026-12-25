import { z } from "zod";
import type { Seat } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Mini golf on the roof garden (v2.35): a three-hole putting course along the garden's east side.
 *
 * Each player putts their own ball in their own browser (plaza-ui `minigolf.ts` holds the holes and
 * the physics). Others only see it: while you play, the browser sends small `golf` updates (where
 * your ball is, which way you aim, a swing), at most about ten a second while the ball rolls, and
 * the server relays them to the room as they are. Nothing about them is stored.
 *
 * A finished round is sent once as `golf_done` with the strokes per hole. The server checks it was
 * plausible (you stand at the course, you swung at least once per hole, it took a while) and counts
 * it towards the mini golf achievements, with daily caps so nobody farms them: three rounds a day,
 * one hole in one per hole a day, one round under par a day.
 *
 * Placements live here, apart from the room tables (like lobby-wardrobe.ts), so the garden's table
 * only spreads `GOLF_OBJECTS` and `GOLF_SEATS`. This file imports only types, so lobby-rooms.ts can
 * import it.
 */

/**
 * Par of each hole, in order: the straight, the dog-leg, the windmill. v2.39 made them more
 * generous (was 2, 3, 3) alongside an easier course. Rounds already stored are strokes only, so
 * nothing about them depends on par.
 */
export const GOLF_PARS = [3, 4, 4] as const;
export const GOLF_HOLE_COUNT = GOLF_PARS.length;
export const GOLF_PAR_TOTAL = GOLF_PARS.reduce((sum, par) => sum + par, 0);
/** A hole ends at this many strokes (penalties included): the ball is picked up. */
export const GOLF_MAX_STROKES = 8;

/** The course and its clubhouse corner in the garden, lobby units. Relayed balls and finished rounds must be in here. */
export const GOLF_COURSE = { x: 1480, y: 60, w: 600, h: 870 } as const;

/** Daily caps on what a round counts for (Jakarta days). */
export const GOLF_ROUNDS_PER_DAY = 3;
/** A round faster than this, from its first swing, is not counted. */
export const GOLF_MIN_ROUND_MS = 20_000;

/** The putter rack (start a round) and the scorecard board (your bests). Ids are sent in `use`-like taps only locally. */
export const GOLF_OBJECTS: readonly RoomObject[] = [
  {
    id: "minigolf",
    kind: "prop",
    bind: "minigolf",
    label: "Putter rack",
    x: 1494,
    y: 452,
    w: 44,
    h: 60,
    stand: { x: 1532, y: 548 },
  },
  {
    id: "golf-card",
    kind: "prop",
    bind: "golfcard",
    label: "Scorecard board",
    x: 1490,
    y: 236,
    w: 76,
    h: 70,
    stand: { x: 1528, y: 364 },
  },
];

/** A bench by the rack to wait your turn on. */
export const GOLF_SEATS: readonly Seat[] = [
  { id: "golf-bench-1", x: 1494, y: 690, kind: "bench", facing: "down" },
  { id: "golf-bench-2", x: 1562, y: 690, kind: "bench", facing: "down" },
];

export const inGolfCourse = (p: { x: number; y: number }, margin = 0): boolean =>
  p.x >= GOLF_COURSE.x - margin &&
  p.x <= GOLF_COURSE.x + GOLF_COURSE.w + margin &&
  p.y >= GOLF_COURSE.y - margin &&
  p.y <= GOLF_COURSE.y + GOLF_COURSE.h + margin;

/** What a relayed update says the player is doing. */
export const GOLF_PHASES = ["aim", "swing", "roll", "sink", "out", "done", "quit"] as const;
export const GolfPhase = z.enum(GOLF_PHASES);
export type GolfPhase = z.infer<typeof GolfPhase>;

const coord = z.int().min(0).max(4096);

/** Browser → server → room: where your ball is and what you are doing. Positions only, no score. */
export const LobbyGolfRequest = z.object({
  kind: z.literal("golf"),
  /** Hole index. */
  h: z
    .int()
    .min(0)
    .max(GOLF_HOLE_COUNT - 1),
  e: GolfPhase,
  x: coord,
  y: coord,
  /** Aim in hundredths of a radian. */
  a: z.int().min(-315).max(315),
  /** Swing power, 0 to 100 (for `swing`). */
  p: z.int().min(0).max(100),
  /** Strokes on this hole so far. */
  s: z.int().min(0).max(GOLF_MAX_STROKES),
});
export type LobbyGolfRequest = z.infer<typeof LobbyGolfRequest>;

export const LobbyGolfEvent = LobbyGolfRequest.extend({ sub: z.string() });
export type LobbyGolfEvent = z.infer<typeof LobbyGolfEvent>;

/** Browser → server: a finished round, strokes per hole (penalties included). */
export const LobbyGolfDoneRequest = z.object({
  kind: z.literal("golf_done"),
  strokes: z.array(z.int().min(1).max(GOLF_MAX_STROKES)).length(GOLF_HOLE_COUNT),
});
export type LobbyGolfDoneRequest = z.infer<typeof LobbyGolfDoneRequest>;
