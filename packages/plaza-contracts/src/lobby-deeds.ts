import { z } from "zod";
import type { LobbyRoomId } from "./lobby.ts";
import { planeNear } from "./lobby-plane.ts";

/**
 * Deeds (v2.39): small things the browser sees and the server checks, for easter eggs and for
 * counted play (patting Rocky, using the TV). Like secrets and feats (lobby-play.ts) the browser
 * sends `{kind: "deed", id}`; the server checks room, distance and the Jakarta clock where the deed
 * names them, then records it:
 *
 * - `egg`: once per person in `achievement_seen` (`lobby.egg`). Repeats change nothing, so an egg
 *   cannot be farmed. Each egg has its own hidden achievement (`telur-<id>`).
 * - `count`: a counter in `achievement_counter` (`lobby.deed.<id>`), bumped at most once per
 *   `gapMs` per person, so holding a key or spamming taps adds one, not hundreds.
 *
 * Ids are stored: never rename one. The drawn props for some eggs are in the browser's
 * `easter-eggs.ts`; this list is the contract both sides share.
 *
 * This file imports only types from lobby.ts, so lobby.ts can import it.
 */

export type LobbyDeedDef = {
  id: string;
  kind: "egg" | "count";
  name: string;
  emoji: string;
  /** What the achievements page may say before it is found (no spoilers). */
  hint: string;
  /** What the achievement says once it is earned. */
  description: string;
  /** Worth the silver tier instead of bronze: luck, timing. Eggs only. */
  hard?: true;
  /** Rooms it can happen in; null for anywhere. */
  rooms: readonly LobbyRoomId[] | null;
  /** Object ids (of the room) the person must stand at, within twice their range. */
  objects?: readonly string[];
  /** Or a spot of the room the person must be within `r` of (plus a little slack). */
  near?: { x: number; y: number; r: number };
  /** Jakarta time of day, minutes since midnight, `[from, to)`. */
  window?: readonly [number, number];
  /** Count deeds: the least time between two counted repeats. Default `DEED_GAP_MS`. */
  gapMs?: number;
  /** Only while the plane is in the sky (lobby-plane.ts); the clock decides, so the server can check it. */
  moment?: "plane";
};

/** The default gap between two counted repeats of one deed. */
export const DEED_GAP_MS = 4_000;

const minutes = (hour: number, minute = 0) => hour * 60 + minute;

export const LOBBY_DEEDS = [
  // ---- Easter eggs ----
  {
    id: "plant-ten",
    kind: "egg",
    name: "Tumbuh subur",
    emoji: "🪴",
    hint: "The little plant on the desk likes attention.",
    description: "Tap the mini plant in the office ten times in a row.",
    rooms: ["office"],
    objects: ["miniplant"],
  },
  {
    id: "tv-cheat",
    kind: "egg",
    name: "Kode remote",
    emoji: "📺",
    hint: "The TV remote has an old trick: left, left, right, right...",
    description:
      "Enter the secret code in front of the lounge TV: left, left, right, right, up, down, up, down, then E.",
    rooms: ["lounge"],
    objects: ["tv"],
  },
  {
    id: "hidden-crack",
    kind: "egg",
    name: "Celah di dinding",
    emoji: "🧱",
    hint: "The archive keeps more than what the shelves say.",
    description: "Find the crack in the archive wall and knock on it three times.",
    rooms: ["archive"],
    near: { x: 620, y: 150, r: 200 },
  },
  {
    id: "golden-duck",
    kind: "egg",
    name: "Bebek emas",
    emoji: "🐤",
    hint: "Now and then something shiny shows up on the garden pond.",
    description: "Catch the golden duck that sometimes appears on the garden pond.",
    hard: true,
    rooms: ["garden"],
    near: { x: 960, y: 500, r: 420 },
  },
  {
    id: "desk-note",
    kind: "egg",
    name: "Catatan di bawah meja",
    emoji: "📝",
    hint: "Someone left something on the office floor.",
    description: "Read the note tucked into a corner of the office floor.",
    rooms: ["office"],
    near: { x: 1300, y: 810, r: 90 },
  },
  {
    id: "time-1717",
    kind: "egg",
    name: "Pesan 17.17",
    emoji: "🕔",
    hint: "The wall clock has a message, but only for a moment in the late afternoon.",
    description: "Tap a wall clock at exactly 17:17 and read its message.",
    hard: true,
    rooms: null,
    objects: ["clock", "clock-1", "clock-2", "clock-digital"],
    window: [minutes(17, 17), minutes(17, 19)],
  },
  {
    id: "cat-keyboard",
    kind: "egg",
    name: "Kucing di keyboard",
    emoji: "😺",
    hint: "After lunch, someone naps in the wrong place.",
    description: "Find the cat asleep on the library laptop keyboard after lunch.",
    hard: true,
    rooms: ["library"],
    near: { x: 248, y: 482, r: 110 },
    window: [minutes(12), minutes(15)],
  },
  {
    id: "fountain-jump",
    kind: "egg",
    name: "Lompat air mancur",
    emoji: "⛲",
    hint: "The garden fountain looks tempting to jump over.",
    description: "Jump (space bar) at the edge of the garden fountain.",
    rooms: ["garden"],
    objects: ["fountain"],
  },
  {
    id: "rack-order",
    kind: "egg",
    name: "Urutan rack",
    emoji: "🖥️",
    hint: "The server racks like to be woken one by one, in order.",
    description: "Tap the server racks in order, from number one to eight.",
    hard: true,
    rooms: ["server"],
    objects: ["rack-1", "rack-2", "rack-3", "rack-4", "rack-5", "rack-6", "rack-7", "rack-8"],
  },
  {
    id: "firefly-dusk",
    kind: "egg",
    name: "Kunang-kunang senja",
    emoji: "✨",
    hint: "The garden glows when the sun goes down.",
    description: "Catch the fireflies that appear in the garden around dusk.",
    hard: true,
    rooms: ["garden"],
    near: { x: 530, y: 750, r: 520 },
    window: [minutes(17, 30), minutes(19)],
  },
  {
    id: "lost-sock",
    kind: "egg",
    name: "Kaus kaki hilang",
    emoji: "🧦",
    hint: "The lounge swallows something everyone is always looking for.",
    description: "Find the lost sock in a corner of the lounge.",
    rooms: ["lounge"],
    near: { x: 1100, y: 740, r: 90 },
  },
  {
    id: "mailbox-knock",
    kind: "egg",
    name: "Ketuk kotak surat",
    emoji: "📮",
    hint: "The lobby mailbox never answers. Maybe if you knock?",
    description: "Knock on the lobby mailbox three times, fast.",
    rooms: ["hallway"],
    objects: ["mailbox"],
  },
  {
    id: "globe-spin",
    kind: "egg",
    name: "Keliling dunia",
    emoji: "🌐",
    hint: "The library globe loves a good spin.",
    description: "Spin the library globe five times, fast.",
    rooms: ["library"],
    objects: ["globe"],
  },
  {
    id: "vending-kick",
    kind: "egg",
    name: "Tendang vending",
    emoji: "🥤",
    hint: "The drinks machine sometimes needs a little nudge.",
    description: "Tap the drinks machine three times, fast, until something drops.",
    rooms: ["pantry", "hallway"],
    objects: ["vending", "drinks"],
  },
  {
    id: "musholla-calm",
    kind: "egg",
    name: "Hening sejenak",
    emoji: "🕌",
    hint: "Some places are best enjoyed by doing nothing.",
    description: "Stay still in the musholla for one full minute.",
    rooms: ["musholla"],
  },
  {
    id: "plane-look",
    kind: "egg",
    name: "Lihat ke atas",
    emoji: "🛫",
    hint: "Every so often something passes far above the office. Look up.",
    description:
      "Be at a window, or out in the garden, when the plane passes over the office. In the garden you only see its shadow.",
    hard: true,
    // Rooms with sky: windows in the top wall, or the open garden. plaza-ui's easter-eggs.test.ts keeps this in step with `roomHasSky`.
    rooms: ["office", "lounge", "cafe", "rest", "garden", "training", "warehouse"],
    moment: "plane",
  },

  // ---- Counted play ----
  {
    id: "pat-rocky",
    kind: "count",
    name: "Sahabat Rocky",
    emoji: "🐶",
    hint: "The office dog likes a scratch.",
    description: "Pat Rocky, the office dog.",
    rooms: ["office"],
    gapMs: 5_000,
  },
  {
    id: "pat-cat",
    kind: "count",
    name: "Pecinta kucing",
    emoji: "🐱",
    hint: "The lobby cats like a pat when they are in the mood.",
    description: "Pat the lobby cats.",
    rooms: null,
    gapMs: 5_000,
  },
  {
    id: "tv-used",
    kind: "count",
    name: "Operator TV",
    emoji: "📡",
    hint: "The big screen on the wall wants switching on.",
    description: "Use a TV in the lounge, training room or gym.",
    rooms: ["lounge", "training", "gym"],
    objects: ["tv", "tv-training", "tv-gym"],
    gapMs: 8_000,
  },
  {
    id: "radio-used",
    kind: "count",
    name: "Tukang putar lagu",
    emoji: "🎶",
    hint: "A radio and a jukebox are waiting to be tuned.",
    description: "Use the office radio or the lounge jukebox.",
    rooms: ["office", "lounge"],
    objects: ["radio", "jukebox"],
    gapMs: 8_000,
  },
] as const satisfies readonly LobbyDeedDef[];

export type LobbyDeedId = (typeof LOBBY_DEEDS)[number]["id"];
export const LobbyDeedId = z.enum(LOBBY_DEEDS.map((deed) => deed.id) as [LobbyDeedId, ...LobbyDeedId[]]);

export const deedById = (id: string): LobbyDeedDef | null =>
  (LOBBY_DEEDS as readonly LobbyDeedDef[]).find((deed) => deed.id === id) ?? null;

/** The eggs, and the counted deeds. */
export const LOBBY_EGGS = LOBBY_DEEDS.filter((deed) => deed.kind === "egg");
export const LOBBY_COUNTED_DEEDS = LOBBY_DEEDS.filter((deed) => deed.kind === "count");

/** Browser to server: I did this. Recorded once (eggs) or counted with a gap (count deeds); answered with nothing. */
export const LobbyDeedRequest = z.object({ kind: z.literal("deed"), id: LobbyDeedId });

/** Minutes since midnight in Jakarta (UTC+7, no daylight saving) for an instant. */
export const jakartaMinutes = (at: Date): number => (at.getUTCHours() * 60 + at.getUTCMinutes() + 7 * 60) % (24 * 60);

/** Whether a deed that needs the plane in the sky has it at `at` (true when it names no moment). */
export const inDeedMoment = (deed: Pick<LobbyDeedDef, "moment">, at: Date): boolean =>
  deed.moment !== "plane" || planeNear(at.getTime());

/** Whether `at` falls in a deed's Jakarta time window (true when it has none). */
export const inDeedWindow = (deed: Pick<LobbyDeedDef, "window">, at: Date): boolean => {
  if (!deed.window) return true;
  const now = jakartaMinutes(at);
  return now >= deed.window[0] && now < deed.window[1];
};
