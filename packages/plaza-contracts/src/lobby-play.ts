import { z } from "zod";
import type { LobbyRoomId } from "./lobby.ts";

/**
 * Play in the lobby (v2.33): the secrets people stumble on, and the shared drawing board.
 *
 * Secrets are found in the browser (a combo on the arcade, a book on the shelf, a key sequence).
 * The browser tells the server `{kind: "secret", id}`; the server checks the person is in one of
 * the secret's rooms and, when the secret belongs to an object, standing at it, then records it
 * once in the achievement tally (`achievement_seen`, so finding it again changes nothing). Nothing
 * else depends on a secret. Each has an achievement of its own (v2.35, see LOBBY_FEATS below and
 * docs/lobby-design.md) whose tier pays level XP; a secret itself gives nothing.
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
  /** Worth the silver tier (80) instead of bronze (40): luck, timing or a long haul. */
  hard?: true;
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
    hard: true,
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
    emoji: "☕",
    hint: "One cup in twenty is special.",
    hard: true,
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
  {
    id: "konami",
    name: "Old habits",
    emoji: "🎉",
    hint: "Up, up, down, down…",
    rooms: null,
  },
  {
    id: "piggy-full",
    name: "Savings goal",
    emoji: "🐷",
    hint: "Keep feeding it.",
    rooms: ["cafe"],
    object: "piggy",
  },
  {
    id: "purring-cat",
    name: "Purr",
    emoji: "🐈",
    hint: "Sleeping cats like quiet company.",
    rooms: null,
  },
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
    emoji: "🌬️",
    hint: "The vane knows where north is, sometimes.",
    hard: true,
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
  {
    id: "pet-pals",
    name: "Pet pals",
    emoji: "🐕",
    hint: "Make friends with three pets in a row.",
    hard: true,
    rooms: null,
  },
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
    emoji: "🏹",
    hint: "Aim for the middle.",
    hard: true,
    rooms: ["lounge"],
    object: "dartboard",
  },
  {
    id: "make-a-wish",
    name: "Make a wish",
    emoji: "🌠",
    hint: "Check a clock at the right minute.",
    hard: true,
    rooms: null,
  },
  {
    id: "rubik-solved",
    name: "Cubed",
    emoji: "🧊",
    hint: "Keep twisting.",
    rooms: ["lounge"],
    object: "rubik",
  },
] as const satisfies readonly LobbySecretDef[];

export type LobbySecretId = (typeof LOBBY_SECRETS)[number]["id"];
export const LobbySecretId = z.enum(LOBBY_SECRETS.map((secret) => secret.id) as [LobbySecretId, ...LobbySecretId[]]);

export const secretById = (id: string): LobbySecretDef | null =>
  (LOBBY_SECRETS as readonly LobbySecretDef[]).find((secret) => secret.id === id) ?? null;

/** Browser → server: I found this secret. */
export const LobbySecretRequest = z.object({ kind: z.literal("secret"), id: LobbySecretId });

// ---------------------------------------------------------------------------------------------
// Feats (v2.35)
// ---------------------------------------------------------------------------------------------

/**
 * Feats are the lobby's other things worth a badge: feeding the fish, watering the herbs, a long
 * paper plane, a finished Snake round. They work like secrets (the browser decides, sends
 * `{kind: "feat", id}`, the server checks room and distance and records it once in
 * `achievement_seen`), but they do not count towards Pemburu Rahasia: each has its own achievement,
 * hidden until earned. Feats the server can see for itself (every gym machine, every lift floor,
 * every season) are not listed here. Ids are stored: never rename one.
 */
export const LOBBY_FEATS = [
  {
    id: "feed-fish",
    name: "Fish dinner",
    emoji: "🐟",
    hint: "Somebody hungry lives wherever there is water.",
    rooms: ["cafe", "garden"],
  },
  {
    id: "feed-birds",
    name: "Seed money",
    emoji: "🐦",
    hint: "Fill something up and wait for company.",
    rooms: ["garden"],
    object: "feeder",
  },
  {
    id: "full-bloom",
    name: "Green thumb",
    emoji: "🌼",
    hint: "Patience, and a little water every day.",
    hard: true,
    rooms: ["garden"],
    object: "planter",
  },
  {
    id: "long-flight",
    name: "Long haul",
    emoji: "✈️",
    hint: "Paper can go further than you think.",
    rooms: ["training"],
    object: "planes",
  },
  {
    id: "play-keys",
    name: "Fingers on the keys",
    emoji: "🎹",
    hint: "The lounge has an instrument that likes company.",
    rooms: ["lounge"],
    object: "piano",
  },
  {
    id: "typing-test",
    name: "Touch typist",
    emoji: "⌨️",
    hint: "Somebody is timing you at the library desks.",
    rooms: ["library"],
  },
  {
    id: "snake-charmer",
    name: "Snake charmer",
    emoji: "🐍",
    hint: "Eat, grow, do not bite yourself.",
    hard: true,
    rooms: ["library"],
  },
  {
    id: "watch-party",
    name: "Movie night",
    emoji: "🍿",
    hint: "Some things are better when the whole room sees the end.",
    rooms: ["lounge", "training"],
  },
  {
    id: "find-receptionist",
    name: "Front desk",
    emoji: "🛎️",
    hint: "Somebody has been waiting at the front all day.",
    rooms: ["hallway"],
    object: "reception",
  },
  {
    id: "storm-proof",
    name: "Stormproof",
    emoji: "⛈️",
    hint: "Bad weather outside is no reason to leave.",
    hard: true,
    rooms: null,
  },
  {
    id: "clockwork",
    name: "Clockwork",
    emoji: "🕰️",
    hint: "Three special minutes, three checks.",
    hard: true,
    rooms: null,
  },
  {
    id: "server-check",
    name: "On call",
    emoji: "📟",
    hint: "Somewhere a console knows how the building's brain is feeling.",
    rooms: ["server"],
    object: "console",
  },
  {
    id: "crank-archive",
    name: "Paper trail",
    emoji: "📜",
    hint: "Old files hide behind shelves that move.",
    rooms: ["archive"],
    object: "compactor",
  },
  {
    // The office kit (lobby-office-kit.ts): counted per kind in the browser, both dispensers as one.
    id: "office-kit",
    name: "Office regular",
    emoji: "🖇️",
    hint: "The little things around the office all do something.",
    rooms: [
      "hallway",
      "office",
      "library",
      "lounge",
      "meeting",
      "meeting-valve",
      "meeting-pipe",
      "pantry",
      "cafe",
      "gym",
      "rest",
    ],
  },
] as const satisfies readonly LobbySecretDef[];

export type LobbyFeatId = (typeof LOBBY_FEATS)[number]["id"];
export const LobbyFeatId = z.enum(LOBBY_FEATS.map((feat) => feat.id) as [LobbyFeatId, ...LobbyFeatId[]]);

export const featById = (id: string): LobbySecretDef | null =>
  (LOBBY_FEATS as readonly LobbySecretDef[]).find((feat) => feat.id === id) ?? null;

/** Browser → server: I did this. */
export const LobbyFeatRequest = z.object({ kind: z.literal("feat"), id: LobbyFeatId });

// ---------------------------------------------------------------------------------------------
// The drawing board
// ---------------------------------------------------------------------------------------------

/** The pens. Index 0 is the eraser (it paints the board's white). */
export const DOODLE_COLOURS = ["#fbfbf8", "#1f2937", "#c81e2c", "#2563eb", "#16a34a", "#f59e0b"] as const;
/** Pen widths, as a share of the board's 1000-unit width. */
export const DOODLE_WIDTHS = [4, 8, 18] as const;
/** Points are on a 0..DOODLE_GRID grid across and down the board. */
export const DOODLE_GRID = 1000;
/** Width over height of the sheet a stroke's grid covers. */
export const DOODLE_PORTRAIT = 5 / 7;
export const DOODLE_LANDSCAPE = 5 / 3;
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
  /**
   * Drawn on the portrait board (v2.47): its grid covers a `DOODLE_PORTRAIT` sheet. Left out, the
   * grid covers a `DOODLE_LANDSCAPE` one, as on the old board (and on scratch paper): a board of
   * the other shape shows it whole, centred, never stretched.
   */
  tall: z.boolean().optional(),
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
