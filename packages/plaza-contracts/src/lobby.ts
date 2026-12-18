import { z } from "zod";

/**
 * The lobby (module M7): a shared 2D room on the realtime hub's `lobby` channel. Everyone is a
 * coloured shape with initials or an emoji face. The server owns positions: it checks each move
 * against the room's bounds and the top speed and sends everyone's positions about ten times a
 * second. Chat is never stored.
 */

export const LOBBY_CHANNEL = "lobby";

/** Room size in lobby units. The canvas scales it to fit. */
export const LOBBY_SIZE = { width: 960, height: 600 } as const;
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

export const LobbyShape = z.enum(["circle", "blob"]);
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

export const LobbyEmote = z.enum(["wave", "clap", "coffee", "fire"]);
export type LobbyEmote = z.infer<typeof LobbyEmote>;
export const EMOTE_GLYPH: Record<LobbyEmote, string> = { wave: "👋", clap: "👏", coffee: "☕", fire: "🔥" };

export const ZoneId = z.enum(["pantry", "meeting", "focus", "arcade"]);
export type ZoneId = z.infer<typeof ZoneId>;

export type Zone = {
  id: ZoneId;
  name: string;
  emoji: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** A Plaza page the zone links to, under the PlazaApp mount. */
  link: string | null;
};

/** The room's areas. A person is in a zone when their centre is inside it. */
export const ZONES: readonly Zone[] = [
  { id: "focus", name: "Focus booth", emoji: "🎧", x: 30, y: 30, w: 250, h: 210, link: "/focus" },
  { id: "meeting", name: "Meeting corner", emoji: "💬", x: 560, y: 30, w: 370, h: 230, link: null },
  { id: "pantry", name: "Pantry", emoji: "🍜", x: 30, y: 350, w: 290, h: 220, link: "/pesan-bareng" },
  { id: "arcade", name: "Arcade", emoji: "🕹️", x: 640, y: 350, w: 290, h: 220, link: "/games" },
];

export function zoneAt(x: number, y: number): ZoneId | null {
  return ZONES.find((zone) => x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h)?.id ?? null;
}

/** A focus status from the focus timer (M5), shown for people in the focus booth. */
export const LobbyFocus = z.object({ status: z.enum(["fokus", "istirahat"]), ends_at: z.iso.datetime().nullable() });
export type LobbyFocus = z.infer<typeof LobbyFocus>;

const coord = z.number().finite();

export const LobbyPerson = z.object({
  sub: z.string(),
  name: z.string(),
  initials: z.string(),
  avatar: LobbyAvatar,
  x: coord,
  y: coord,
  zone: ZoneId.nullable(),
  idle: z.boolean(),
  /** Only while the person is in the focus booth and their timer runs. */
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
  /** Anything but position changed: avatar, zone, idle, focus. */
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
]);
export type LobbyServerEvent = z.infer<typeof LobbyServerEvent>;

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
