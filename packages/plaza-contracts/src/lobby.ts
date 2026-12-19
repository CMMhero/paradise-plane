import { z } from "zod";

/**
 * The lobby (module M7): small shared rooms on the realtime hub. Each room is its own channel
 * `lobby:<room>`; the bare `lobby` channel is the directory (room counts and who is online).
 * Everyone is a little character. The server owns positions and seats: it checks each move against
 * the room's walkable area and the top speed, gives each seat to the first claim, and sends
 * positions about ten times a second. Chat is never stored.
 */

/** The directory channel. Rooms are `lobby:<room>`; see `roomChannel`. */
export const LOBBY_CHANNEL = "lobby";
/** Radius of a character, and the margin it keeps from the walls. */
export const AVATAR_RADIUS = 18;
/** Top walking speed in lobby units per second. Clients walk a little slower so they never trip it. */
export const MAX_SPEED = 260;
/** How often the server sends positions. */
export const TICK_HZ = 10;
/** No move, chat or emote for this long marks a person idle. */
export const IDLE_AFTER_MS = 5 * 60_000;
export const CHAT_MAX = 140;
/** A speech bubble shows this long. The server keeps the last line this long, in memory only. */
export const BUBBLE_MS = 6_000;
/** How close to a seat's spot a person must be to sit on it. */
export const SIT_RANGE = 56;
/** A seated person who moves further than this from the seat stands up. */
export const STAND_DISTANCE = 4;
/** Seated, quiet this long and no focus timer running: the seat is given back. Longer than a pomodoro cycle, so a quiet person sitting through the room clock keeps it. */
export const SEAT_IDLE_MS = 40 * 60_000;
/** How close two people must be to wave, high-five or pat. */
export const INTERACT_RANGE = 140;

export const LOBBY_COLORS = [
  "#c81e2c",
  "#2f7d5b",
  "#3c64b1",
  "#8a5a2b",
  "#7a4fa3",
  "#b2477d",
  "#0f7686",
  "#b45309",
  "#4b5563",
  "#1d6f42",
] as const;
export const LobbyColor = z.enum(LOBBY_COLORS);

/** The head: a plain circle or blob, or one with ears. */
export const LobbyShape = z.enum(["circle", "blob", "cat", "bear", "bunny"]);
export type LobbyShape = z.infer<typeof LobbyShape>;

export const LOBBY_EMOJI = [
  "😀",
  "😎",
  "🤓",
  "🙂",
  "😴",
  "🤠",
  "🥳",
  "🤖",
  "👻",
  "🐱",
  "🐶",
  "🦊",
  "🐼",
  "🐸",
  "🌻",
  "🔧",
  "🚀",
  "☕",
  "🍜",
  "🎧",
] as const;

/** `initials` draws the person's initials; anything else is one emoji from `LOBBY_EMOJI`. */
export const LobbyFace = z.union([z.literal("initials"), z.enum(LOBBY_EMOJI)]);
export type LobbyFace = z.infer<typeof LobbyFace>;

/** `GET`/`PUT /api/lobby/avatar`. Saved per person. */
export const LobbyAvatar = z.object({ color: LobbyColor, shape: LobbyShape, face: LobbyFace });
export type LobbyAvatar = z.infer<typeof LobbyAvatar>;

export const DEFAULT_AVATAR: LobbyAvatar = { color: LOBBY_COLORS[2], shape: "circle", face: "initials" };

export const LobbyEmote = z.enum(["wave", "clap", "coffee", "fire", "heart", "laugh"]);
export type LobbyEmote = z.infer<typeof LobbyEmote>;
export const EMOTE_GLYPH: Record<LobbyEmote, string> = {
  wave: "👋",
  clap: "👏",
  coffee: "☕",
  fire: "🔥",
  heart: "❤️",
  laugh: "😂",
};

/** Something one person does to another nearby. */
export const LobbyInteraction = z.enum(["wave", "high-five", "pat"]);
export type LobbyInteraction = z.infer<typeof LobbyInteraction>;
export const INTERACTION_GLYPH: Record<LobbyInteraction, string> = { wave: "👋", "high-five": "🙌", pat: "🫶" };

export const LOBBY_ROOM_IDS = ["lounge", "library", "cafe"] as const;
export const LobbyRoomId = z.enum(LOBBY_ROOM_IDS);
export type LobbyRoomId = z.infer<typeof LobbyRoomId>;

export const SeatKind = z.enum(["desk", "sofa", "stool"]);
export type SeatKind = z.infer<typeof SeatKind>;

/** A spot a person can sit on. `facing` is where the furniture in front of them is. */
export type Seat = { id: string; x: number; y: number; kind: SeatKind; facing: "up" | "down" | "left" | "right" };

/** A named part of a room. `link` is a Plaza page under the PlazaApp mount, offered while you stand in the area. */
export type RoomArea = {
  id: string;
  name: string;
  emoji: string;
  x: number;
  y: number;
  w: number;
  h: number;
  link: { path: string; label: string } | null;
};

export type LobbyRoomDef = {
  id: LobbyRoomId;
  name: string;
  emoji: string;
  blurb: string;
  /** People allowed in at once. */
  capacity: number;
  size: { width: number; height: number };
  /** Where a character's centre may go. Walls and the top shelf row are outside it. */
  walk: { minX: number; minY: number; maxX: number; maxY: number };
  /** Where people appear, by the door. */
  spawn: { x: number; y: number; w: number; h: number };
  seats: readonly Seat[];
  areas: readonly RoomArea[];
  /** The room runs the shared pomodoro clock (`pomodoroAt`). */
  pomodoro: boolean;
};

const seatRow = (prefix: string, kind: SeatKind, facing: Seat["facing"], y: number, xs: number[]): Seat[] =>
  xs.map((x, i) => ({ id: `${prefix}${i + 1}`, x, y, kind, facing }));

/** The rooms. Sizes are in lobby units; the art draws one tile per 32 units. */
export const LOBBY_ROOMS: readonly LobbyRoomDef[] = [
  {
    id: "lounge",
    name: "Lounge",
    emoji: "🛋️",
    blurb: "Sofas, games and small talk.",
    capacity: 40,
    size: { width: 800, height: 512 },
    walk: { minX: 34, minY: 92, maxX: 766, maxY: 486 },
    spawn: { x: 320, y: 420, w: 160, h: 50 },
    seats: [
      ...seatRow("sofa-top-", "sofa", "down", 196, [244, 300, 356]),
      ...seatRow("sofa-bottom-", "sofa", "up", 404, [244, 300, 356]),
      { id: "armchair", x: 136, y: 300, kind: "sofa", facing: "right" },
      ...seatRow("arcade-", "stool", "up", 214, [600, 664, 728]),
      ...seatRow("beanbag-", "sofa", "up", 420, [620, 712]),
    ],
    areas: [
      { id: "rug", name: "Sofa corner", emoji: "🛋️", x: 100, y: 150, w: 330, h: 300, link: null },
      {
        id: "arcade",
        name: "Arcade",
        emoji: "🕹️",
        x: 560,
        y: 80,
        w: 220,
        h: 190,
        link: { path: "/games", label: "Play a game" },
      },
    ],
    pomodoro: false,
  },
  {
    id: "library",
    name: "Focus Library",
    emoji: "📚",
    blurb: "Quiet desks and a shared pomodoro.",
    capacity: 24,
    size: { width: 704, height: 480 },
    walk: { minX: 34, minY: 124, maxX: 670, maxY: 454 },
    spawn: { x: 250, y: 400, w: 200, h: 40 },
    seats: [
      ...seatRow("desk-a", "desk", "up", 212, [104, 200, 296, 392]),
      ...seatRow("desk-b", "desk", "up", 332, [104, 200, 296, 392]),
      { id: "nook-1", x: 600, y: 210, kind: "sofa", facing: "left" },
      { id: "nook-2", x: 600, y: 320, kind: "sofa", facing: "left" },
    ],
    areas: [
      {
        id: "desks",
        name: "Desks",
        emoji: "🍅",
        x: 56,
        y: 140,
        w: 400,
        h: 230,
        link: { path: "/focus", label: "Open the focus timer" },
      },
      { id: "nook", name: "Reading nook", emoji: "📖", x: 500, y: 140, w: 180, h: 240, link: null },
    ],
    pomodoro: true,
  },
  {
    id: "cafe",
    name: "Cafe",
    emoji: "☕",
    blurb: "Coffee breaks and lunch orders.",
    capacity: 24,
    size: { width: 640, height: 448 },
    walk: { minX: 34, minY: 92, maxX: 606, maxY: 422 },
    spawn: { x: 230, y: 370, w: 180, h: 40 },
    seats: [
      ...seatRow("stool-", "stool", "up", 172, [80, 144, 208, 272]),
      { id: "table-1a", x: 392, y: 180, kind: "stool", facing: "right" },
      { id: "table-1b", x: 488, y: 180, kind: "stool", facing: "left" },
      { id: "table-2a", x: 392, y: 300, kind: "stool", facing: "right" },
      { id: "table-2b", x: 488, y: 300, kind: "stool", facing: "left" },
      ...seatRow("booth-", "sofa", "up", 330, [96, 176]),
    ],
    areas: [
      {
        id: "counter",
        name: "Counter",
        emoji: "🍜",
        x: 40,
        y: 70,
        w: 280,
        h: 140,
        link: { path: "/radio", label: "Tune in to the radio" },
      },
      { id: "tables", name: "Tables", emoji: "☕", x: 350, y: 120, w: 260, h: 240, link: null },
    ],
    pomodoro: false,
  },
];

export const roomChannel = (id: LobbyRoomId) => `${LOBBY_CHANNEL}:${id}`;

/** The room a `lobby:<room>` channel names, or null for the directory or an unknown room. */
export function roomOfChannel(channel: string): LobbyRoomDef | null {
  const [prefix, id] = channel.split(":");
  if (prefix !== LOBBY_CHANNEL || !id) return null;
  return LOBBY_ROOMS.find((room) => room.id === id) ?? null;
}

export const roomById = (id: LobbyRoomId): LobbyRoomDef => LOBBY_ROOMS.find((room) => room.id === id)!;

export function seatOf(room: LobbyRoomDef, id: string | null): Seat | null {
  return id === null ? null : (room.seats.find((seat) => seat.id === id) ?? null);
}

export function areaAt(room: LobbyRoomDef, x: number, y: number): RoomArea | null {
  return room.areas.find((area) => x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h) ?? null;
}

/** The shared pomodoro of a room with `pomodoro`: 25 minutes focus, 5 break, on the half hour. */
export const ROOM_POMODORO = { focus_ms: 25 * 60_000, break_ms: 5 * 60_000 } as const;

export function pomodoroAt(now: number): { phase: "focus" | "break"; endsAt: number; plannedMs: number } {
  const cycle = ROOM_POMODORO.focus_ms + ROOM_POMODORO.break_ms;
  const start = now - (((now % cycle) + cycle) % cycle);
  return now < start + ROOM_POMODORO.focus_ms
    ? { phase: "focus", endsAt: start + ROOM_POMODORO.focus_ms, plannedMs: ROOM_POMODORO.focus_ms }
    : { phase: "break", endsAt: start + cycle, plannedMs: ROOM_POMODORO.break_ms };
}

/** A focus status from the focus timer (M5), shown while the person is seated. */
export const LobbyFocus = z.object({ status: z.enum(["fokus", "istirahat"]), ends_at: z.iso.datetime().nullable() });
export type LobbyFocus = z.infer<typeof LobbyFocus>;

const coord = z.number().finite();

/** A division badge: its emoji (may be "") and short code. */
export const LobbyBadge = z.object({ emoji: z.string(), code: z.string() });
export type LobbyBadge = z.infer<typeof LobbyBadge>;

export const LobbyPerson = z.object({
  sub: z.string(),
  name: z.string(),
  initials: z.string(),
  avatar: LobbyAvatar,
  x: coord,
  y: coord,
  /** The person's division from Space, as a badge on their name tag. */
  badge: LobbyBadge.nullable(),
  /** The seat they sit on, an id from the room's `seats`. */
  seat: z.string().nullable(),
  idle: z.boolean(),
  /** Only while the person is seated and their timer runs. */
  focus: LobbyFocus.nullable(),
  /** The last chat line while its bubble shows. */
  bubble: z.object({ text: z.string(), at: z.iso.datetime() }).nullable(),
});
export type LobbyPerson = z.infer<typeof LobbyPerson>;

/** What a browser publishes on `lobby`. */
export const LobbyClientEvent = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("move"), x: coord, y: coord }),
  z.object({
    kind: z.literal("chat"),
    // Code units are capped too, so a line of stacked combining marks can't pass as short.
    text: z
      .string()
      .trim()
      .min(1)
      .max(CHAT_MAX * 4)
      .refine((text) => graphemeCount(text) <= CHAT_MAX, `at most ${CHAT_MAX} characters`),
  }),
  z.object({ kind: z.literal("emote"), emote: LobbyEmote }),
  /** Claim a seat. Sitting where you already sit changes nothing. */
  z.object({ kind: z.literal("sit"), seat: z.string().min(1).max(40) }),
  z.object({ kind: z.literal("stand") }),
  z.object({ kind: z.literal("interact"), to: z.string().min(1).max(200), action: LobbyInteraction }),
]);
export type LobbyClientEvent = z.infer<typeof LobbyClientEvent>;

export const LobbyMove = z.object({ sub: z.string(), x: coord, y: coord });
export type LobbyMove = z.infer<typeof LobbyMove>;

/** What the server sends on `lobby`. */
export const LobbyServerEvent = z.discriminatedUnion("kind", [
  /** Right after subscribing: everyone in the room, you included. */
  z.object({
    kind: z.literal("snapshot"),
    you: z.string(),
    people: z.array(LobbyPerson),
    muted_until: z.iso.datetime().nullable(),
  }),
  z.object({ kind: z.literal("join"), person: LobbyPerson }),
  z.object({ kind: z.literal("leave"), sub: z.string() }),
  /** Anything but position changed: avatar, seat, idle, focus. */
  z.object({ kind: z.literal("update"), person: LobbyPerson }),
  /** Positions that changed since the last tick. */
  z.object({ kind: z.literal("tick"), moves: z.array(LobbyMove) }),
  z.object({
    kind: z.literal("chat"),
    id: z.string(),
    sub: z.string(),
    name: z.string(),
    text: z.string(),
    at: z.iso.datetime(),
  }),
  z.object({ kind: z.literal("emote"), sub: z.string(), emote: LobbyEmote, at: z.iso.datetime() }),
  /** Sent to the muted person only. `until` null means the mute was lifted. */
  z.object({ kind: z.literal("muted"), until: z.iso.datetime().nullable() }),
  /** Sent to the claimant only: someone else got the seat first. */
  z.object({ kind: z.literal("seat_taken"), seat: z.string() }),
  z.object({
    kind: z.literal("interact"),
    from: z.string(),
    to: z.string(),
    action: LobbyInteraction,
    at: z.iso.datetime(),
  }),
]);
export type LobbyServerEvent = z.infer<typeof LobbyServerEvent>;

/** One person in the directory: where they are and whether they are working. */
export const LobbyOnline = z.object({
  sub: z.string(),
  name: z.string(),
  initials: z.string(),
  avatar: LobbyAvatar,
  badge: LobbyBadge.nullable(),
  room: LobbyRoomId,
  seated: z.boolean(),
  focus: LobbyFocus.nullable(),
  idle: z.boolean(),
});
export type LobbyOnline = z.infer<typeof LobbyOnline>;

/** What the server sends on the directory channel `lobby`: on subscribe and on every change, at most once a second. */
export const LobbyDirectoryEvent = z.object({
  kind: z.literal("directory"),
  rooms: z.array(z.object({ id: LobbyRoomId, count: z.int().nonnegative() })),
  online: z.array(LobbyOnline),
});
export type LobbyDirectoryEvent = z.infer<typeof LobbyDirectoryEvent>;

export const ModerationAction = z.enum(["mute", "kick"]);
export type ModerationAction = z.infer<typeof ModerationAction>;

/** `POST /api/lobby/moderation`, admins only. */
export const ModerationInput = z.object({
  sub: z.string().min(1),
  action: ModerationAction,
  minutes: z
    .int()
    .min(1)
    .max(7 * 24 * 60),
  reason: z.string().trim().max(200).default(""),
});
export type ModerationInput = z.input<typeof ModerationInput>;

export const ModerationRecord = z.object({
  id: z.int(),
  sub: z.string(),
  name: z.string(),
  action: ModerationAction,
  until: z.iso.datetime(),
  reason: z.string(),
  by_sub: z.string(),
  created_at: z.iso.datetime(),
});
export type ModerationRecord = z.infer<typeof ModerationRecord>;

/** `GET /api/lobby/moderation`: mutes and kicks still running. */
export const ModerationList = z.array(ModerationRecord);
export type ModerationList = z.infer<typeof ModerationList>;

/** `GET /api/lobby/me` */
export const LobbyMe = z.object({
  avatar: LobbyAvatar,
  muted_until: z.iso.datetime().nullable(),
  kicked_until: z.iso.datetime().nullable(),
});
export type LobbyMe = z.infer<typeof LobbyMe>;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Characters as people count them: "👍🏽" and "é" (e plus a combining accent) are one each. */
export function graphemeCount(text: string): number {
  let count = 0;
  for (const _ of segmenter.segment(text)) count += 1;
  return count;
}

/** Up to two initials from a name: "Rina Wulandari" → "RW", "agus" → "A". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words.slice(0, 1);
  return letters.map((word) => String.fromCodePoint(word.codePointAt(0)!).toUpperCase()).join("") || "?";
}
