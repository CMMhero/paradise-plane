import { z } from "zod";
import { AQUARIUM_COOLDOWN_MS, AQUARIUM_FEED_MS } from "./lobby-aquarium.ts";
import { LobbyFloorId } from "./lobby-floors.ts";
import {
  CHARGE_MS,
  FLIP_BACK,
  LIFT_MOVE_MS,
  LIFT_UP_MS,
  PLUG_MS,
  SHINE_MS,
  UNPLUG_MS,
  WASH_MS,
} from "./lobby-garage.ts";
import { VACUUM_CHOICES, VACUUM_PAT_MS } from "./lobby-vacuum.ts";
import { COFFEES, FACE_MS, FINGER_MS, LobbyDrink, WATERS, type ObjectChoice } from "./lobby-machines.ts";

/**
 * Interactables: things in a room a person walks up to and uses with E (or a tap on the prompt).
 *
 * A room lists its objects (`LobbyRoomDef.objects`); each names a `kind` from `OBJECT_KINDS`, and
 * the kind says what using it does. Three modes:
 *
 * - `server`: the browser sends `use`; the server checks the person stands at the object
 *   (`stand`, within the kind's `range`), its rate limit, the person's cooldown for that object and,
 *   for `exclusive` kinds, that nobody else is using it. It then tells the room (`use` event), so
 *   everyone sees the effect (steam, a microwave's light) for `busyMs`, and gives the person a
 *   short `status` (holding a cup) for `statusMs`. Nothing is stored.
 * - `lift`: the browser opens the floor picker and sends `lift` with a floor; the server answers
 *   like a door (see lobby-floors.ts).
 * - `local`: handled in the browser only: screens, boards, shelves and terminals open a panel. A
 *   later feature binds them through `bind` (a widget id, a stock category) and the UI's handler
 *   registry (plaza-ui `world-objects.ts`). No server round trip, so nothing to validate.
 *
 * Seats stay seats: beds, hammocks, benches and the presenter's spot are seat kinds in lobby.ts,
 * because a seat already gives one person the spot and stands them up when they walk off.
 *
 * This file imports no values from lobby.ts, so lobby.ts can import it.
 */

/** How close (from the object's `stand` spot) a person must be to use it, unless the kind says otherwise. */
export const OBJECT_RANGE = 64;
/** ...or from one of a table's `spots`. */
export const SPOT_RANGE = 32;

export const OBJECT_KINDS = [
  "coffee",
  "water",
  "microwave",
  "vending",
  "screen",
  "shelf",
  "terminal",
  "lift",
  // v2.33: the livelier world.
  "clock",
  "prop",
  "doodle",
  "exercise",
  "play",
  "toggle",
  "camera",
  // The library's bookshelves: they open the host's wiki.
  "bookshelf",
  // Watch together: a TV that plays YouTube in step for the room (lobby-watch.ts).
  "tv",
  // v2.35: a glass tank of fish to feed (lobby-aquarium.ts).
  "aquarium",
  // v2.35, the meeting room's screen sharing (handlers live in plaza-ui): the big wall display,
  // the presenter's spot at the head of the table, and small screens on the table.
  "meetingscreen",
  "meetingpodium",
  "sharescreen",
  // v2.47, pretend machines (lobby-machines.ts): two readers, the filter dispenser, the espresso machine.
  "fingerprint",
  "facescan",
  "filter",
  "espresso",
  // v2.48, the garage's working corners (lobby-garage.ts).
  "evcharger",
  "carwash",
  "carlift",
  // v2.48: the robot vacuums (lobby-vacuum.ts); their boxes follow them in the browser.
  "vacuum",
  // v2.48: the terrace's umbrellas.
  "umbrella",
] as const;
export const ObjectKind = z.enum(OBJECT_KINDS);
export type ObjectKind = z.infer<typeof ObjectKind>;

/** What a person carries or does for a little while after using something. Ids are only ever added. */
export const LOBBY_STATUSES = ["coffee", "water", "heating", "snack", "workout", "playing"] as const;
export const LobbyStatusKind = z.enum(LOBBY_STATUSES);
export type LobbyStatusKind = z.infer<typeof LobbyStatusKind>;

export const LobbyStatus = z.object({
  kind: LobbyStatusKind,
  until: z.iso.datetime(),
  /** What is in the cup, from a machine that offers a choice; drawn in the hand from `from` on, when it is poured. */
  drink: LobbyDrink.optional().catch(undefined),
  from: z.iso.datetime().optional(),
});
export type LobbyStatus = z.infer<typeof LobbyStatus>;

/** The glyph a status floats beside the person, and its words for screen readers and the name tag. */
export const STATUS_INFO: Record<LobbyStatusKind, { glyph: string; label: string }> = {
  coffee: { glyph: "☕", label: "Having a coffee" },
  water: { glyph: "🥤", label: "Having some water" },
  heating: { glyph: "♨️", label: "Heating lunch" },
  snack: { glyph: "🍫", label: "Having a snack" },
  workout: { glyph: "💪", label: "Working out" },
  playing: { glyph: "🏓", label: "Playing a game" },
};

export type ObjectMode = "server" | "lift" | "local";

export type ObjectKindDef = {
  label: string;
  emoji: string;
  /** The action, as a button: "Make coffee". The prompt reads "Press E to make coffee". */
  verb: string;
  mode: ObjectMode;
  /** Distance from the object's `stand` spot within which it can be used. */
  range: number;
  /** The object shows its effect this long after a use. */
  busyMs: number;
  /** Only one person at a time: refused as `busy` while someone else's use runs. */
  exclusive: boolean;
  /**
   * With `exclusive`: only the first part of the effect takes hands (plugging in, the wash itself).
   * After it the object is free for the next person while the effect runs on (charging, a clean car).
   */
  handsMs?: number;
  /**
   * It stays the way it was left (plugged in, raised) for `busyMs`, and a use meanwhile puts it back:
   * that use says `FLIP_BACK` for `choice` and runs this long.
   */
  backMs?: number;
  /** One person may use the same object again only after this long. */
  cooldownMs: number;
  /** What the person holds afterwards, and how long. */
  status: LobbyStatusKind | null;
  statusMs: number;
  /**
   * A switch (lights, blinds, a fan): a use while its effect runs ends it at once instead of
   * starting it again. "Running" means switched (lights off, blinds shut, fan on); it lapses on its
   * own after `busyMs`, so a room never stays dark for good.
   */
  toggle?: boolean;
  /** Counts as a workout for the lobby's exercise achievement (once per person per day). */
  workout?: boolean;
  /**
   * A fish tank: the server also caps feeds per tank per hour (refused as `full`) and keeps the
   * recent feed times for the snapshot (lobby-aquarium.ts).
   */
  feeds?: boolean;
  /** What you pick when you use it (a drink), each with its own running time in place of `busyMs`. The first is the default. */
  choices?: readonly ObjectChoice[];
  /**
   * It stands in one of these until somebody puts it in another; a use names the one it wants (`choice`), so two
   * people pressing at once agree instead of undoing each other. With no use running it stands as the browser's
   * own rule says (an umbrella: open in the sun).
   */
  states?: readonly string[];
  /** What `cooldown` means here, for the person: "You are already in." */
  again?: string;
};

const local = (label: string, emoji: string, verb: string): ObjectKindDef => ({
  label,
  emoji,
  verb,
  mode: "local",
  range: OBJECT_RANGE + 16,
  busyMs: 0,
  exclusive: false,
  cooldownMs: 0,
  status: null,
  statusMs: 0,
});

export const OBJECT_KIND_INFO: Record<ObjectKind, ObjectKindDef> = {
  umbrella: {
    label: "Umbrella",
    emoji: "⛱️",
    verb: "Open the umbrella",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: 30 * 60_000,
    exclusive: false,
    cooldownMs: 2_500,
    status: null,
    statusMs: 0,
    states: ["open", "closed"],
  },
  coffee: {
    label: "Coffee machine",
    emoji: "☕",
    verb: "Make coffee",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: 4_000,
    exclusive: true,
    cooldownMs: 30_000,
    status: "coffee",
    statusMs: 20_000,
  },
  water: {
    label: "Water dispenser",
    emoji: "🚰",
    verb: "Get water",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: 2_500,
    exclusive: false,
    cooldownMs: 15_000,
    status: "water",
    statusMs: 15_000,
  },
  microwave: {
    label: "Microwave",
    emoji: "🍱",
    verb: "Heat lunch",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: 10_000,
    exclusive: true,
    cooldownMs: 20_000,
    status: "heating",
    statusMs: 10_000,
  },
  vending: {
    label: "Snack machine",
    emoji: "🍫",
    verb: "Buy a snack",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: 2_000,
    exclusive: true,
    cooldownMs: 30_000,
    status: "snack",
    statusMs: 20_000,
  },
  screen: local("Screen", "🖥️", "Look at the screen"),
  shelf: local("Rack", "📦", "Check the stock"),
  terminal: local("Terminal", "💻", "Open the terminal"),
  clock: local("Clock", "🕒", "Check the time"),
  prop: local("Thing", "✨", "Have a look"),
  doodle: local("Drawing board", "🖍️", "Draw on the board"),
  camera: local("Security camera", "📹", "Watch the cameras"),
  bookshelf: local("Bookshelf", "📚", "Browse the shelves"),
  tv: local("TV", "📺", "Watch together"),
  meetingscreen: local("Meeting screen", "🖥️", "Open the meeting screen"),
  meetingpodium: local("Presenter spot", "🎙️", "Present"),
  sharescreen: local("Table screen", "💻", "Share your screen"),
  exercise: {
    label: "Exercise",
    emoji: "💪",
    verb: "Work out",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: 8_000,
    exclusive: true,
    // A second shorter than the effect: someone staying on it renews in time, so a set never breaks off
    // and nobody else gets the machine in between.
    cooldownMs: 7_000,
    status: "workout",
    statusMs: 9_000,
    workout: true,
  },
  play: {
    label: "Table game",
    emoji: "🏓",
    verb: "Play a round",
    mode: "server",
    range: OBJECT_RANGE + 16,
    busyMs: 8_000,
    exclusive: false,
    cooldownMs: 7_000,
    status: "playing",
    statusMs: 9_000,
  },
  toggle: {
    label: "Switch",
    emoji: "💡",
    verb: "Flip the switch",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: 30 * 60_000,
    exclusive: false,
    cooldownMs: 1_500,
    status: null,
    statusMs: 0,
    toggle: true,
  },
  aquarium: {
    label: "Aquarium",
    emoji: "🐠",
    verb: "Feed the fish",
    mode: "server",
    range: OBJECT_RANGE + 16,
    busyMs: AQUARIUM_FEED_MS,
    exclusive: false,
    cooldownMs: AQUARIUM_COOLDOWN_MS,
    status: null,
    statusMs: 0,
    feeds: true,
  },
  // Pretend readers: no status, no XP, nothing stored, and no door waits for them.
  fingerprint: {
    label: "Fingerprint reader",
    emoji: "🫆",
    verb: "Scan your finger",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: FINGER_MS,
    exclusive: true,
    cooldownMs: FINGER_MS + 2_000,
    status: null,
    statusMs: 0,
    again: "It knows you already.",
  },
  facescan: {
    label: "Face reader",
    emoji: "🙂",
    verb: "Show your face",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: FACE_MS,
    exclusive: true,
    cooldownMs: FACE_MS + 2_000,
    status: null,
    statusMs: 0,
    again: "It knows you already.",
  },
  filter: {
    label: "Water filter",
    emoji: "🚰",
    verb: "Pour some water",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: WATERS[0].busyMs,
    exclusive: true,
    cooldownMs: 15_000,
    status: "water",
    statusMs: 24_000,
    choices: WATERS,
  },
  espresso: {
    label: "Espresso machine",
    emoji: "☕",
    verb: "Make a coffee",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: COFFEES[0].busyMs,
    exclusive: true,
    cooldownMs: 30_000,
    status: "coffee",
    statusMs: 30_000,
    choices: COFFEES,
  },
  evcharger: {
    label: "Car charger",
    emoji: "🔌",
    verb: "Plug in the car",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: CHARGE_MS,
    exclusive: true,
    handsMs: PLUG_MS,
    backMs: UNPLUG_MS,
    cooldownMs: PLUG_MS + 600,
    status: null,
    statusMs: 0,
    again: "One moment, the cable is still moving.",
  },
  carwash: {
    label: "Car wash",
    emoji: "🧽",
    verb: "Wash the car",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: WASH_MS + SHINE_MS,
    exclusive: true,
    handsMs: WASH_MS,
    cooldownMs: WASH_MS + 2_000,
    status: null,
    statusMs: 0,
    again: "It is still dripping. Give it a moment.",
  },
  carlift: {
    label: "Car lift",
    emoji: "🔧",
    verb: "Raise the car",
    mode: "server",
    range: OBJECT_RANGE,
    busyMs: LIFT_UP_MS,
    exclusive: true,
    handsMs: LIFT_MOVE_MS,
    backMs: LIFT_MOVE_MS,
    cooldownMs: LIFT_MOVE_MS + 600,
    status: null,
    statusMs: 0,
    again: "The lift is still moving.",
  },
  vacuum: {
    label: "Robot vacuum",
    emoji: "🤖",
    verb: "Say hi to the robot",
    mode: "server",
    range: OBJECT_RANGE + 16,
    busyMs: VACUUM_PAT_MS,
    exclusive: false,
    cooldownMs: 1_500,
    status: null,
    statusMs: 0,
    choices: VACUUM_CHOICES,
    again: "It had an order a moment ago. Give it a minute.",
  },
  lift: {
    label: "Lift",
    emoji: "🛗",
    verb: "Take the lift",
    mode: "lift",
    range: OBJECT_RANGE + 16,
    busyMs: 0,
    exclusive: false,
    cooldownMs: 0,
    status: null,
    statusMs: 0,
  },
};

/** How a `screen` looks in the room. The art draws each; a bound widget decides what it shows. */
export const SCREEN_VARIANTS = ["wall", "monitor", "whiteboard", "projector", "board"] as const;
export type ScreenVariant = (typeof SCREEN_VARIANTS)[number];

export type RoomObject = {
  /** Unique in its room. Sent in `use` and `lift`. */
  id: string;
  kind: ObjectKind;
  /** The art's footprint: top-left corner and size, in lobby units. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where a person stands to use it, inside the walkable area. A lift lets people out here. */
  stand: { x: number; y: number };
  /** A games table's places, one player each; you walk to the nearest free one. Usable from there too. */
  spots?: readonly { x: number; y: number }[];
  /** Its own name in prompts, instead of the kind's ("Pipes rack"). */
  label?: string;
  /**
   * What a later feature binds to this object: a widget id for a screen or board, a stock category
   * for a shelf or terminal. Free text, read only by the handler registered for the kind.
   */
  bind?: string;
  /** Screens only. */
  variant?: ScreenVariant;
};

export const objectKind = (kind: ObjectKind): ObjectKindDef => OBJECT_KIND_INFO[kind];

/** What was picked at `kind`: `choice`, its default when none was named, null for a kind without choices or an unknown one. */
export const choiceOf = (kind: ObjectKind, choice: string | undefined): ObjectChoice | null => {
  const { choices } = OBJECT_KIND_INFO[kind];
  return choices?.find((one) => one.id === choice) ?? (choice === undefined ? (choices?.[0] ?? null) : null);
};

/** How long a use of `kind` runs, with what was picked (or put back: `FLIP_BACK`). */
export const useMs = (kind: ObjectKind, choice?: string): number => {
  const { backMs, busyMs } = OBJECT_KIND_INFO[kind];
  if (backMs !== undefined && choice === FLIP_BACK) return backMs;
  return choiceOf(kind, choice)?.busyMs ?? busyMs;
};

/** Whether `use` still has whoever started it busy at an `exclusive` object, so nobody else can take it. */
export function handsOn(kind: ObjectKind, use: Pick<ObjectUse, "until" | "choice"> | undefined, now: number): boolean {
  const { exclusive, handsMs } = OBJECT_KIND_INFO[kind];
  if (!exclusive || !use || use.until <= now) return false;
  return handsMs === undefined || now < use.until - useMs(kind, use.choice) + handsMs;
}

/** Whether `object` is the way someone left it (plugged in, raised), so using it now puts it back. */
export const leftOn = (kind: ObjectKind, use: Pick<ObjectUse, "until" | "choice"> | undefined, now: number): boolean =>
  OBJECT_KIND_INFO[kind].backMs !== undefined && use !== undefined && use.until > now && use.choice !== FLIP_BACK;

export const objectLabel = (object: RoomObject): string => object.label ?? OBJECT_KIND_INFO[object.kind].label;

export const objectById = (room: { objects: readonly RoomObject[] }, id: string | null): RoomObject | null =>
  id === null ? null : (room.objects.find((object) => object.id === id) ?? null);

/** Whether someone at `p` stands close enough to use `object`. The server judges where their queued walk ends. */
export const inUseRange = (object: RoomObject, p: { x: number; y: number }): boolean =>
  Math.hypot(object.stand.x - p.x, object.stand.y - p.y) <= OBJECT_KIND_INFO[object.kind].range ||
  (object.spots?.some((spot) => Math.hypot(spot.x - p.x, spot.y - p.y) <= SPOT_RANGE) ?? false);

/** The usable object nearest to `p` whose range covers it, or null. */
export function objectNear(room: { objects: readonly RoomObject[] }, p: { x: number; y: number }): RoomObject | null {
  let best: RoomObject | null = null;
  let bestD = Infinity;
  for (const object of room.objects) {
    const d = Math.hypot(object.stand.x - p.x, object.stand.y - p.y);
    if (d <= OBJECT_KIND_INFO[object.kind].range && d < bestD) {
      best = object;
      bestD = d;
    }
  }
  return best;
}

/** The object whose footprint (grown by `margin`) holds `p`, for taps. */
export function objectAt(room: { objects: readonly RoomObject[] }, p: { x: number; y: number }, margin = 8) {
  return (
    room.objects.find(
      (o) => p.x >= o.x - margin && p.x <= o.x + o.w + margin && p.y >= o.y - margin && p.y <= o.y + o.h + margin,
    ) ?? null
  );
}

/** An object's running effect: who used it and until when (ms since the epoch). */
export type ObjectUse = {
  by: string;
  until: number;
  /** What was picked (a drink), for a kind with choices. */
  choice?: string;
  /** Browser only: the same text on every screen for this one use, to seed small surprises. */
  key?: string;
};

/**
 * Why a `use` was refused. `far`: not at the object. `busy`: someone else is using it. `cooldown`:
 * you just did. `full`: a fish tank already had its feeds for the hour (lobby-aquarium.ts).
 */
export const UseRefusal = z.enum(["far", "busy", "cooldown", "full"]);
export type UseRefusal = z.infer<typeof UseRefusal>;

const objectId = z.string().min(1).max(40);

/** Browser → server: use the object (mode `server` only). */
export const LobbyUseRequest = z.object({
  kind: z.literal("use"),
  object: objectId,
  /** One of the kind's `choices`; left out by older browsers, which get the first. */
  choice: z.string().max(20).optional(),
});
/** Browser → server: ride the lift `object` to `floor`. Answered with a `door` event whose `door` is the lift's id. */
export const LobbyLiftRequest = z.object({ kind: z.literal("lift"), object: objectId, floor: LobbyFloorId });

/** An object in use right now, in the snapshot, so someone arriving sees the steam too. */
export const LobbyObjectState = z.object({
  id: z.string(),
  by: z.string(),
  until: z.iso.datetime(),
  choice: z.string().optional(),
});
export type LobbyObjectState = z.infer<typeof LobbyObjectState>;

/** Server → room: `sub` used `object`; it shows its effect until `until`. `status` is what they now hold. */
export const LobbyUseEvent = z.object({
  kind: z.literal("use"),
  sub: z.string(),
  object: z.string(),
  at: z.iso.datetime(),
  until: z.iso.datetime(),
  status: LobbyStatus.nullable(),
  choice: z.string().optional(),
});
/** Server → the person only: their `use` was refused. */
export const LobbyUseRefusedEvent = z.object({
  kind: z.literal("use_refused"),
  object: z.string(),
  reason: UseRefusal,
});
