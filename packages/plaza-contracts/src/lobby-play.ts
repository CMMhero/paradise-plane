import { z } from "zod";
import type { LobbyRoomId } from "./lobby.ts";

/**
 * Play in the lobby (v2.33): the secrets people stumble on, and the shared drawing board.
 *
 * Secrets are found in the browser (a combo on the arcade, a book on the shelf, a key sequence).
 * The browser tells the server `{kind: "secret", id}`; the server checks the person is in one of
 * the secret's rooms and, when the secret belongs to an object, standing at it, then records it
 * once in the achievement tally (`achievement_seen`, so finding it again changes nothing). Nothing
 * else depends on a secret, and none gives XP beyond the achievement tier it counts towards.
 *
 * The drawing board relays strokes to everyone in the room: colours from a fixed palette, points
 * on a 0..1000 grid, a cap on points per stroke and strokes per board, a rate limit, and the board
 * clears itself after a quiet spell. No text travels.
 *
 * This file imports only types from lobby.ts, so lobby.ts can import it.
 */

export type LobbySecretDef = {
  id: string;
  name: string;
  emoji: string;
  /** What the achievements page may say about it before it is found (no spoilers). */
  hint: string;
  /** Rooms it can be found in; null for anywhere in the lobby. */
  rooms: readonly LobbyRoomId[] | null;
  /** The object it belongs to: the finder must stand at it (twice its range). */
  object?: string;
};

/** Ids are stored in `achievement_seen`: never rename one. Maintainers: see docs/lobby-design.md. */
export const LOBBY_SECRETS = [
  {
    id: "arcade-combo",
    name: "High score",
    emoji: "🕹️",
    hint: "Some cabinets reward a quick hand.",
    rooms: ["lounge"],
    object: "arcade",
  },
  {
    id: "secret-shelf",
    name: "The reading lamp",
    emoji: "📕",
    hint: "Not every book is for reading.",
    rooms: ["library"],
    object: "book",
  },
  {
    id: "golden-cup",
    name: "Golden cup",
    emoji: "🏆",
    hint: "One cup in twenty is special.",
    rooms: ["cafe", "pantry"],
    object: "coffee",
  },
  {
    id: "rubber-duck",
    name: "Squeak",
    emoji: "🦆",
    hint: "Something in the pond is not a real duck.",
    rooms: ["garden"],
    object: "duck",
  },
  { id: "konami", name: "Old habits", emoji: "🎉", hint: "Up, up, down, down…", rooms: null },
  { id: "piggy-full", name: "Savings goal", emoji: "🐷", hint: "Keep feeding it.", rooms: ["cafe"], object: "piggy" },
  { id: "purring-cat", name: "Purr", emoji: "🐈", hint: "Sleeping cats like quiet company.", rooms: null },
  {
    id: "garden-gnome",
    name: "Gnome spotted",
    emoji: "🧙",
    hint: "Someone small hides in the garden.",
    rooms: ["garden"],
    object: "gnome",
  },
  {
    id: "true-north",
    name: "True north",
    emoji: "🧭",
    hint: "The vane knows where north is, sometimes.",
    rooms: ["garden"],
    object: "vane",
  },
  {
    id: "plant-whisperer",
    name: "Plant whisperer",
    emoji: "🌿",
    hint: "Plants like a chat.",
    rooms: ["office"],
    object: "fern",
  },
  { id: "pet-pals", name: "Pet pals", emoji: "🐾", hint: "Make friends with three pets in a row.", rooms: null },
  {
    id: "hidden-message",
    name: "Between the lines",
    emoji: "🖼️",
    hint: "Look closely at the hallway's pictures.",
    rooms: ["hallway"],
    object: "painting",
  },
  {
    id: "bullseye",
    name: "Bullseye",
    emoji: "🎯",
    hint: "Aim for the middle.",
    rooms: ["lounge"],
    object: "dartboard",
  },
  { id: "make-a-wish", name: "Make a wish", emoji: "🌠", hint: "Check a clock at the right minute.", rooms: null },
  { id: "rubik-solved", name: "Cubed", emoji: "🧊", hint: "Keep twisting.", rooms: ["lounge"], object: "rubik" },
] as const satisfies readonly LobbySecretDef[];

export type LobbySecretId = (typeof LOBBY_SECRETS)[number]["id"];
export const LobbySecretId = z.enum(LOBBY_SECRETS.map((secret) => secret.id) as [LobbySecretId, ...LobbySecretId[]]);

export const secretById = (id: string): LobbySecretDef | null =>
  (LOBBY_SECRETS as readonly LobbySecretDef[]).find((secret) => secret.id === id) ?? null;

/** Browser → server: I found this secret. */
export const LobbySecretRequest = z.object({ kind: z.literal("secret"), id: LobbySecretId });

// ---------------------------------------------------------------------------------------------
// The drawing board
// ---------------------------------------------------------------------------------------------

/** The pens. Index 0 is the eraser (it paints the board's white). */
export const DOODLE_COLOURS = ["#fbfbf8", "#1f2937", "#c81e2c", "#2563eb", "#16a34a", "#f59e0b"] as const;
/** Pen widths, as a share of the board's 1000-unit width. */
export const DOODLE_WIDTHS = [4, 8, 18] as const;
/** Points are on a 0..DOODLE_GRID grid across and down the board. */
export const DOODLE_GRID = 1000;
/** Points in one stroke; a longer drag is sent as several strokes. */
export const DOODLE_MAX_POINTS = 64;
/** Strokes a board keeps; the oldest go first. */
export const DOODLE_MAX_STROKES = 400;
/** A board nobody drew on for this long is wiped. */
export const DOODLE_IDLE_CLEAR_MS = 15 * 60_000;
/** Strokes and clears per person: a burst, then this many a second. */
export const DOODLE_BURST = 8;
export const DOODLE_PER_S = 3;

const gridPoint = z.int().min(0).max(DOODLE_GRID);

export const DoodleStroke = z.object({
  /** Index into `DOODLE_COLOURS`. */
  c: z
    .int()
    .min(0)
    .max(DOODLE_COLOURS.length - 1),
  /** Index into `DOODLE_WIDTHS`. */
  w: z
    .int()
    .min(0)
    .max(DOODLE_WIDTHS.length - 1),
  /** x0, y0, x1, y1, …: at least one point, at most `DOODLE_MAX_POINTS`. */
  p: z
    .array(gridPoint)
    .min(2)
    .max(DOODLE_MAX_POINTS * 2)
    .refine((points) => points.length % 2 === 0, "points come in pairs"),
});
export type DoodleStroke = z.infer<typeof DoodleStroke>;

const boardId = z.string().min(1).max(40);

/** Browser → server: a stroke on board `object`, or wipe it. You must stand at the board. */
export const LobbyDoodleRequest = z.object({ kind: z.literal("doodle"), object: boardId, stroke: DoodleStroke });
export const LobbyDoodleClearRequest = z.object({ kind: z.literal("doodle_clear"), object: boardId });

/** Server → room: someone drew, or wiped the board. */
export const LobbyDoodleEvent = z.object({
  kind: z.literal("doodle"),
  object: z.string(),
  sub: z.string(),
  stroke: DoodleStroke,
});
export const LobbyDoodleClearEvent = z.object({ kind: z.literal("doodle_clear"), object: z.string(), sub: z.string() });

/** A board's strokes in the snapshot, oldest first. */
export const LobbyDoodleState = z.object({ object: z.string(), strokes: z.array(DoodleStroke) });
export type LobbyDoodleState = z.infer<typeof LobbyDoodleState>;

/** Adds a stroke to a board's list, keeping the newest `DOODLE_MAX_STROKES`. Both sides use it. */
export function addStroke(strokes: DoodleStroke[], stroke: DoodleStroke): void {
  strokes.push(stroke);
  if (strokes.length > DOODLE_MAX_STROKES) strokes.splice(0, strokes.length - DOODLE_MAX_STROKES);
}
