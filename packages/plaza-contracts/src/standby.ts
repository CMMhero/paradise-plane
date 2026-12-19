import { z } from "zod";
import { DEFAULT_STATION, LyricLine, LyricsStatus, RadioOffReason, StationId } from "./radio.ts";
import { IssuePriority } from "./space-api.ts";

/**
 * M12 Standby: a docked tablet as a smart display. The widget registry below is the single
 * source for what a tile can hold. The server validates layouts and builds the feed from it,
 * the web app renders from it.
 */

export const DeviceKind = z.enum(["pribadi", "ruang"]);
export type DeviceKind = z.infer<typeof DeviceKind>;

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");

/** A screen shows the layout for the way it is held or mounted. */
export const Orientation = z.enum(["landscape", "portrait"]);
export type Orientation = z.infer<typeof Orientation>;

export const GRID_LIMITS: Record<
  Orientation,
  { cols: { min: number; max: number }; rows: { min: number; max: number } }
> = {
  landscape: { cols: { min: 2, max: 4 }, rows: { min: 2, max: 3 } },
  portrait: { cols: { min: 1, max: 3 }, rows: { min: 2, max: 4 } },
};

/** Tile size as `<columns>x<rows>`. */
export type TileSize = `${1 | 2 | 3 | 4}x${1 | 2 | 3 | 4}`;

export function sizeOf(size: TileSize): { w: number; h: number } {
  const [w, h] = size.split("x").map(Number);
  return { w: w!, h: h! };
}

export const TasksData = z.object({
  total: z.int().nonnegative(),
  issues: z.array(
    z.object({
      ref: z.string(),
      name: z.string(),
      priority: IssuePriority,
      target_date: isoDate.nullable(),
      project_name: z.string(),
    }),
  ),
});
export type TasksData = z.infer<typeof TasksData>;

export const CalendarData = z.object({
  /** Days with open items due, for the owner of a personal tablet. Always empty on room boards. */
  due: z.array(z.object({ date: isoDate, count: z.int().positive() })),
  holidays: z.array(z.object({ date: isoDate, name: z.string() })),
  /** False until Plaza has an office holiday list. */
  holidays_known: z.boolean(),
});
export type CalendarData = z.infer<typeof CalendarData>;

export const WeatherData = z.object({
  label: z.string(),
  temperature: z.number(),
  /** WMO weather code, as Open-Meteo returns it. */
  code: z.int(),
  is_day: z.boolean(),
  /** The next hours, local office time (`YYYY-MM-DDTHH:MM`). */
  hours: z.array(
    z.object({
      time: z.string(),
      temperature: z.number(),
      code: z.int(),
      precipitation_probability: z.int().nullable(),
    }),
  ),
});
export type WeatherData = z.infer<typeof WeatherData>;

export const BrandData = z.object({
  name: z.string(),
  tagline: z.string(),
  /** Null until the official logo is configured; the widget then draws a placeholder mark. */
  logo_url: z.string().nullable(),
});
export type BrandData = z.infer<typeof BrandData>;

export const AnnouncementsData = z.object({
  items: z.array(
    z.object({ title: z.string(), body: z.string(), from: z.string().nullable(), posted_at: isoDateTime }),
  ),
  /** `placeholder` until Space exposes announcements to Plaza. */
  source: z.enum(["placeholder", "space"]),
});
export type AnnouncementsData = z.infer<typeof AnnouncementsData>;

/** A radio room for a display: what plays, where it is, and its synced lyrics. Nothing personal (room boards show it). */
export const RadioWidgetData = z.object({
  room: z.object({ id: StationId, name: z.string(), emoji: z.string().nullable() }),
  /** The tile asked for a room that is gone, so this is the default room instead. */
  fallback: z.boolean(),
  off: RadioOffReason.nullable(),
  now_playing: z
    .object({
      track_id: z.int(),
      title: z.string(),
      channel: z.string().nullable(),
      artwork_url: z.url(),
      duration_s: z.int(),
      started_at: isoDateTime.nullable(),
      paused: z.boolean(),
    })
    .nullable(),
  lyrics: z.object({ status: LyricsStatus, lines: z.array(LyricLine) }),
  listeners: z.int(),
  /** Open public rooms, for the tile's room picker. */
  rooms: z.array(z.object({ id: StationId, name: z.string(), emoji: z.string().nullable() })),
  server_time: isoDateTime,
});
export type RadioWidgetData = z.infer<typeof RadioWidgetData>;

export const FEEDS = {
  brand: BrandData,
  tasks: TasksData,
  calendar: CalendarData,
  weather: WeatherData,
  announcements: AnnouncementsData,
  radio: RadioWidgetData,
} as const;
export type FeedKey = keyof typeof FEEDS;
export type FeedData<K extends FeedKey> = z.infer<(typeof FEEDS)[K]>;

/** Where a widget's data comes from. `coming_soon` widgets wait for the module that owns their data. */
export type WidgetSource =
  | { kind: "client" }
  | { kind: "server"; feed: FeedKey }
  | { kind: "coming_soon"; module: "M2" | "M3" | "M5" };

export type WidgetDef = {
  name: string;
  description: string;
  sizes: readonly TileSize[];
  /** Must be in `sizes`. Used when a tile is added. */
  defaultSize: TileSize;
  /** Every field has a default, so `{}` is valid options. */
  options: z.ZodObject;
  source: WidgetSource;
  /** Shown on room boards. A room has no owner, so nothing personal may appear. */
  roomSafe: boolean;
};

const noOptions = z.object({});

export const WIDGETS = {
  clock: {
    name: "Clock",
    description: "Time and date. Runs on the tablet, never needs the network.",
    sizes: ["2x1", "1x1", "2x2", "3x1"],
    defaultSize: "2x1",
    options: z.object({
      seconds: z.boolean().default(false).describe("Show seconds"),
      date: z.boolean().default(true).describe("Show the date"),
    }),
    source: { kind: "client" },
    roomSafe: true,
  },
  logo: {
    name: "Company logo",
    description: "PT Paradise Perkasa logo.",
    sizes: ["1x1", "2x1"],
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "server", feed: "brand" },
    roomSafe: true,
  },
  tasks: {
    name: "My tasks",
    description: "Open Space items assigned to you, closest due date first.",
    sizes: ["1x2", "1x1", "2x1", "2x2", "1x3"],
    defaultSize: "1x2",
    options: z.object({ limit: z.int().min(1).max(10).default(10).describe("Most items to list") }),
    source: { kind: "server", feed: "tasks" },
    roomSafe: false,
  },
  calendar: {
    name: "Calendar",
    description: "This month, with your due dates and office holidays.",
    sizes: ["1x1", "1x2", "2x2"],
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "server", feed: "calendar" },
    roomSafe: true,
  },
  weather: {
    name: "Weather",
    description: "Now and the next hours, from Open-Meteo.",
    sizes: ["1x1", "2x1", "1x2"],
    defaultSize: "1x1",
    options: z.object({
      label: z.string().trim().min(1).max(40).default("Tangerang").describe("Place name"),
      lat: z.number().min(-90).max(90).default(-6.1783).describe("Latitude"),
      lon: z.number().min(-180).max(180).default(106.6319).describe("Longitude"),
    }),
    source: { kind: "server", feed: "weather" },
    roomSafe: true,
  },
  timer: {
    name: "Timer",
    description: "A countdown you start and pause on the tablet.",
    sizes: ["1x1", "2x1"],
    defaultSize: "1x1",
    options: z.object({ minutes: z.int().min(1).max(180).default(25).describe("Minutes") }),
    source: { kind: "client" },
    roomSafe: true,
  },
  countdown: {
    name: "Countdown",
    description: "Time left until a daily cut-off, such as the 17:00 dispatch.",
    sizes: ["1x1", "2x1"],
    defaultSize: "1x1",
    options: z.object({
      label: z.string().trim().min(1).max(40).default("Until 17:00 dispatch").describe("Label"),
      until: clockTime.default("17:00").describe("Until (HH:MM)"),
    }),
    source: { kind: "client" },
    roomSafe: true,
  },
  announcements: {
    name: "Announcements",
    description: "Office announcements.",
    sizes: ["2x1", "1x1", "2x2", "1x2"],
    defaultSize: "2x1",
    options: noOptions,
    source: { kind: "server", feed: "announcements" },
    roomSafe: true,
  },
  reminders: {
    name: "Reminders",
    description: "Your next reminders from Plaza notes.",
    sizes: ["1x1", "1x2"],
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "coming_soon", module: "M5" },
    roomSafe: false,
  },
  focus: {
    name: "Focus timer",
    description: "The focus block running on your Space item.",
    sizes: ["1x1", "2x1"],
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "coming_soon", module: "M5" },
    roomSafe: false,
  },
  radio: {
    name: "Radio",
    description: "What a radio room is playing, with synced lyrics.",
    sizes: ["1x1", "2x1", "2x2", "3x2", "4x3"],
    defaultSize: "2x2",
    options: z.object({
      // `input` tells the board editor to offer a room picker instead of a text box.
      room: StationId.default(DEFAULT_STATION).meta({ input: "radio-room", description: "Room" }),
    }),
    source: { kind: "server", feed: "radio" },
    roomSafe: true,
  },
  streak: {
    name: "Streak",
    description: "Your work-day streak.",
    sizes: ["1x1"],
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "coming_soon", module: "M2" },
    roomSafe: false,
  },
  leaderboard: {
    name: "Leaderboard",
    description: "This week's top people and divisions.",
    sizes: ["1x1", "1x2"],
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "coming_soon", module: "M3" },
    roomSafe: true,
  },
} as const satisfies Record<string, WidgetDef>;

export type WidgetKey = keyof typeof WIDGETS;
export const WIDGET_KEYS = Object.keys(WIDGETS) as WidgetKey[];
export const WidgetKey = z.enum(WIDGET_KEYS as [WidgetKey, ...WidgetKey[]]);

/** Registry invariants the type system can't express. Server boot and tests call this. */
export function registryProblems(widgets: Record<string, WidgetDef> = WIDGETS): string[] {
  const problems: string[] = [];
  for (const [key, def] of Object.entries(widgets)) {
    if (!def.sizes.includes(def.defaultSize)) problems.push(`${key}: default size ${def.defaultSize} is not allowed`);
    for (const size of def.sizes) {
      const { w, h } = sizeOf(size);
      const fits = Object.values(GRID_LIMITS).some(({ cols, rows }) => w <= cols.max && h <= rows.max);
      if (!fits) problems.push(`${key}: ${size} fits no grid`);
    }
    if (!def.options.safeParse({}).success) problems.push(`${key}: options need a default for every field`);
  }
  return problems;
}

export const NightWindow = z.object({ start: clockTime, end: clockTime });
export type NightWindow = z.infer<typeof NightWindow>;

export const LayoutTile = z.object({
  id: z.string().min(1).max(40),
  widget: WidgetKey,
  x: z.int().min(0),
  y: z.int().min(0),
  w: z.int().min(1),
  h: z.int().min(1),
  options: z.record(z.string(), z.unknown()).default({}),
});
export type LayoutTile = z.infer<typeof LayoutTile>;

/** One orientation's grid. `checkBoard` holds the grid to that orientation's limits. */
export const StandbyLayout = z.object({
  grid: z.object({ cols: z.int().min(1).max(4), rows: z.int().min(1).max(4) }),
  tiles: z.array(LayoutTile).max(16),
});
export type StandbyLayout = z.infer<typeof StandbyLayout>;

/** Enter Standby without a tap. Both off unless someone turns them on for this screen. */
export const AutoEnter = z.object({
  /** Where the browser reports charging (Android Chrome, Chromium desktops): charging and idle for a minute. */
  when_charging: z.boolean(),
  /** Like a screensaver: after this many idle minutes. Null is off. */
  idle_minutes: z.int().min(1).max(240).nullable(),
});
export type AutoEnter = z.infer<typeof AutoEnter>;
export const AUTO_OFF: AutoEnter = { when_charging: false, idle_minutes: null };

/** Everything one screen shows: a layout per orientation, the night window and auto enter. */
export const StandbyBoard = z.object({
  layouts: z.object({ landscape: StandbyLayout, portrait: StandbyLayout }),
  /** Dim and warm the screen in this window. Crosses midnight when `end` is before `start`. */
  night: NightWindow.nullable(),
  auto: AutoEnter,
});
export type StandbyBoard = z.infer<typeof StandbyBoard>;

export type LayoutProblem = { orientation: Orientation } & (
  | { code: "grid_size"; cols: number; rows: number }
  | { code: "duplicate_id"; tile: string }
  | { code: "out_of_bounds"; tile: string }
  | { code: "overlap"; tile: string; other: string }
  | { code: "size_not_allowed"; tile: string; size: string }
  | { code: "bad_options"; tile: string; issues: string[] }
  | { code: "not_room_safe"; tile: string }
);

export function describeProblem(problem: LayoutProblem, board: StandbyBoard): string {
  const layout = board.layouts[problem.orientation];
  const where = problem.orientation === "landscape" ? "Landscape" : "Portrait";
  const name = (id: string) => {
    const tile = layout.tiles.find((t) => t.id === id);
    return tile ? WIDGETS[tile.widget].name : id;
  };
  switch (problem.code) {
    case "grid_size": {
      const { cols, rows } = GRID_LIMITS[problem.orientation];
      return `${where}: a ${problem.cols}×${problem.rows} grid doesn't fit; use ${cols.min} to ${cols.max} columns and ${rows.min} to ${rows.max} rows.`;
    }
    case "duplicate_id":
      return `${where}: two tiles share the id ${problem.tile}.`;
    case "out_of_bounds":
      return `${where}: ${name(problem.tile)} sticks out of the grid.`;
    case "overlap":
      return `${where}: ${name(problem.tile)} overlaps ${name(problem.other)}.`;
    case "size_not_allowed":
      return `${where}: ${name(problem.tile)} can't be ${problem.size}.`;
    case "bad_options":
      return `${where}: ${name(problem.tile)} settings: ${problem.issues.join(", ")}.`;
    case "not_room_safe":
      return `${where}: ${name(problem.tile)} is personal and can't go on a room board.`;
  }
}

/**
 * Check one layout against its orientation's grid limits, the registry and the device kind.
 * On success the tiles' options are parsed, with defaults filled in.
 */
export function checkLayout(
  layout: StandbyLayout,
  orientation: Orientation,
  kind: DeviceKind,
): { layout: StandbyLayout; problems: LayoutProblem[] } {
  const problems: LayoutProblem[] = [];
  const at = { orientation };
  const { cols, rows } = GRID_LIMITS[orientation];
  const { grid } = layout;
  if (grid.cols < cols.min || grid.cols > cols.max || grid.rows < rows.min || grid.rows > rows.max) {
    problems.push({ ...at, code: "grid_size", cols: grid.cols, rows: grid.rows });
  }

  const ids = new Set<string>();
  const owner = new Map<string, string>();
  const tiles: LayoutTile[] = [];
  for (const tile of layout.tiles) {
    const def: WidgetDef = WIDGETS[tile.widget];
    if (ids.has(tile.id)) problems.push({ ...at, code: "duplicate_id", tile: tile.id });
    ids.add(tile.id);

    const size = `${tile.w}x${tile.h}` as TileSize;
    if (!def.sizes.includes(size)) problems.push({ ...at, code: "size_not_allowed", tile: tile.id, size });
    if (kind === "ruang" && !def.roomSafe) problems.push({ ...at, code: "not_room_safe", tile: tile.id });

    const options = def.options.safeParse(tile.options);
    if (!options.success) {
      problems.push({
        ...at,
        code: "bad_options",
        tile: tile.id,
        issues: options.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`),
      });
    } else {
      tiles.push({ ...tile, options: options.data });
    }

    if (tile.x + tile.w > grid.cols || tile.y + tile.h > grid.rows) {
      problems.push({ ...at, code: "out_of_bounds", tile: tile.id });
      continue;
    }
    const reported = new Set<string>();
    for (let y = tile.y; y < tile.y + tile.h; y++) {
      for (let x = tile.x; x < tile.x + tile.w; x++) {
        const other = owner.get(`${x},${y}`);
        if (other && !reported.has(other)) {
          problems.push({ ...at, code: "overlap", tile: tile.id, other });
          reported.add(other);
        }
        owner.set(`${x},${y}`, tile.id);
      }
    }
  }
  return { layout: { ...layout, tiles }, problems };
}

export type CheckedBoard = { ok: true; board: StandbyBoard } | { ok: false; problems: LayoutProblem[] };

/** Check both orientations. On success the board is normalized and ready to store. */
export function checkBoard(board: StandbyBoard, kind: DeviceKind): CheckedBoard {
  const landscape = checkLayout(board.layouts.landscape, "landscape", kind);
  const portrait = checkLayout(board.layouts.portrait, "portrait", kind);
  const problems = [...landscape.problems, ...portrait.problems];
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, board: { ...board, layouts: { landscape: landscape.layout, portrait: portrait.layout } } };
}

const tile = (widget: WidgetKey, x: number, y: number, w = 1, h = 1): LayoutTile => ({
  id: widget,
  widget,
  x,
  y,
  w,
  h,
  options: {},
});

/**
 * Starting boards. They hold only widgets that show real data today and fill every cell, so a
 * new screen never opens on "coming soon" tiles; those stay pickable in the editor. Landscape
 * follows the approved mockup; portrait is for phones and tall screens.
 */
export const DEFAULT_BOARDS: Record<DeviceKind, StandbyBoard> = {
  pribadi: {
    layouts: {
      landscape: {
        grid: { cols: 4, rows: 3 },
        tiles: [
          tile("clock", 0, 0, 2),
          tile("logo", 2, 0),
          tile("tasks", 3, 0, 1, 3),
          tile("calendar", 0, 1, 1, 2),
          tile("weather", 1, 1, 1, 2),
          tile("timer", 2, 1),
          tile("countdown", 2, 2),
        ],
      },
      portrait: {
        grid: { cols: 2, rows: 4 },
        tiles: [
          tile("clock", 0, 0, 2),
          tile("tasks", 0, 1, 2),
          tile("calendar", 0, 2),
          tile("weather", 1, 2),
          tile("timer", 0, 3),
          tile("countdown", 1, 3),
        ],
      },
    },
    night: { start: "21:00", end: "06:00" },
    auto: AUTO_OFF,
  },
  ruang: {
    layouts: {
      landscape: {
        grid: { cols: 4, rows: 3 },
        tiles: [
          tile("clock", 0, 0, 2),
          tile("logo", 2, 0, 2),
          tile("calendar", 0, 1, 2, 2),
          tile("weather", 2, 1, 1, 2),
          tile("countdown", 3, 1),
          tile("timer", 3, 2),
        ],
      },
      portrait: {
        grid: { cols: 2, rows: 4 },
        tiles: [
          tile("clock", 0, 0, 2),
          tile("logo", 0, 1, 2),
          tile("calendar", 0, 2),
          tile("weather", 1, 2),
          tile("countdown", 0, 3),
          tile("timer", 1, 3),
        ],
      },
    },
    night: null,
    auto: AUTO_OFF,
  },
};

export const TileFeed = z.discriminatedUnion("status", [
  /** `stale` is true when the source failed and this is the last good value. */
  z.object({ status: z.literal("ok"), as_of: isoDateTime, stale: z.boolean(), data: z.unknown() }),
  z.object({ status: z.literal("unavailable"), reason: z.string() }),
]);
export type TileFeed = z.infer<typeof TileFeed>;

export const StandbyDeviceSummary = z.object({ id: z.uuid(), name: z.string(), kind: DeviceKind });
export type StandbyDeviceSummary = z.infer<typeof StandbyDeviceSummary>;

/**
 * `GET /api/public/standby/:device/feed` (device token) or `GET /api/standby/me/feed` (your own
 * session, on your own PC or phone). `screen.id` is the device id, or `me`.
 */
export const StandbyFeed = z.object({
  screen: z.object({ id: z.string(), name: z.string(), kind: DeviceKind }),
  board: StandbyBoard,
  version: z.int(),
  /** Whether this screen may edit its own board. Room boards are changed by admins only. */
  can_edit: z.boolean(),
  generated_at: isoDateTime,
  /** By orientation, then tile id. Client-only and coming-soon tiles have no entry. */
  tiles: z.object({
    landscape: z.record(z.string(), TileFeed),
    portrait: z.record(z.string(), TileFeed),
  }),
  /** A new device token. Use it from the next request on; the old one stops working once it is used. */
  rotated_token: z.string().nullable(),
});
export type StandbyFeed = z.infer<typeof StandbyFeed>;

/** Any device-token route when the token is wrong or the device was unpaired. */
export const DeviceUnauthorized = z.object({ error: z.enum(["device_unknown", "device_revoked"]) });
export type DeviceUnauthorized = z.infer<typeof DeviceUnauthorized>;

/** `POST /api/public/standby/pair`. `secret` stays on the screen; `code` goes in the QR. */
export const PairingStarted = z.object({
  code: z.string(),
  secret: z.string(),
  match_number: z.int(),
  expires_at: isoDateTime,
  /** The phone side of pairing, inside Space, with the code filled in. The screen shows it as a QR. */
  approve_url: z.url(),
});
export type PairingStarted = z.infer<typeof PairingStarted>;

/** `POST /api/public/standby/pair/claim` with `Authorization: Pairing <secret>`, polled by the screen. */
export const PairingClaim = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending"), expires_at: isoDateTime }),
  z.object({ status: z.literal("rejected") }),
  z.object({ status: z.literal("expired") }),
  z.object({ status: z.literal("paired"), device: StandbyDeviceSummary, token: z.string() }),
]);
export type PairingClaim = z.infer<typeof PairingClaim>;

/** `GET /api/standby/pairings/:code`, for the person approving. */
export const PairingRequest = z.object({
  code: z.string(),
  expires_at: isoDateTime,
  /** Three numbers; the one the screen shows is among them. */
  choices: z.array(z.int()).length(3),
});
export type PairingRequest = z.infer<typeof PairingRequest>;

export const ApprovePairing = z.object({
  number: z.int(),
  kind: DeviceKind,
  name: z.string().trim().min(1).max(60),
});
export type ApprovePairing = z.infer<typeof ApprovePairing>;

export const PairingError = z.object({ error: z.enum(["wrong_number", "expired", "not_found", "admin_only"]) });
export type PairingError = z.infer<typeof PairingError>;

/** `GET /api/standby/devices`: your paired screens and every room board. */
export const StandbyDevice = StandbyDeviceSummary.extend({
  owner: z.object({ sub: z.string(), name: z.string() }).nullable(),
  paired_at: isoDateTime,
  last_seen_at: isoDateTime.nullable(),
  board: StandbyBoard,
  version: z.int(),
  can_edit: z.boolean(),
});
export type StandbyDevice = z.infer<typeof StandbyDevice>;
export const StandbyDeviceList = z.array(StandbyDevice);

/** `GET /api/standby/me/settings`: what the Plaza shell needs on every page, without the feed. */
export const StandbySettings = z.object({ auto: AutoEnter });
export type StandbySettings = z.infer<typeof StandbySettings>;
