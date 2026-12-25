import { z } from "zod";
import { overlaps, packDense } from "./board.ts";
import type { PlazaFeature } from "./features.ts";
import { DEFAULT_STATION, LyricLine, LyricsStatus, RadioOffReason, StationId } from "./radio.ts";
import { IssuePriority } from "./space-api.ts";

/**
 * Widgets: the one registry behind every widget board. Plaza Home and the Standby display draw
 * from it, the server validates layouts and builds tile data from it, and the web app renders
 * from it. A widget names the surfaces it may go on and the admin switch it needs.
 */

export const Surface = z.enum(["home", "display"]);
export type Surface = z.infer<typeof Surface>;

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime({ offset: true });
/** Stock label of the Countdown tile; boards saved with the old stock label are moved to it. */
export const COUNTDOWN_LABEL = "Until closing time";
const OLD_COUNTDOWN_LABEL = "Until 17:00 dispatch";
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");

/** Tile size as `<columns>x<rows>`. */
export type TileSize = `${1 | 2 | 3 | 4}x${1 | 2 | 3 | 4}`;
/** The widest and tallest a tile can be: the widest grid (Home and the largest display) is 4 cells. */
export const MAX_TILE_SPAN = 4;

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
  /** Days with open items due, for the owner of a personal board. Always empty on room boards. */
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
  /** The track on air or, when the queue is empty, the room's autoplay station (`track_id` null). */
  now_playing: z
    .object({
      track_id: z.int().nullable(),
      title: z.string(),
      channel: z.string().nullable(),
      /** Null for a direct stream or the autoplay station: show `emoji` or a radio icon. */
      artwork_url: z.url().nullable(),
      /** Null for a live item: no progress bar. */
      duration_s: z.int().nullable(),
      started_at: isoDateTime.nullable(),
      paused: z.boolean(),
      live: z.boolean(),
      emoji: z.string().nullable(),
    })
    .nullable(),
  lyrics: z.object({ status: LyricsStatus, lines: z.array(LyricLine) }),
  listeners: z.int(),
  /** Open public rooms, for the tile's room picker. */
  rooms: z.array(z.object({ id: StationId, name: z.string(), emoji: z.string().nullable() })),
  server_time: isoDateTime,
});
export type RadioWidgetData = z.infer<typeof RadioWidgetData>;

/**
 * A person's week so far (Monday to Sunday, Asia/Jakarta), from Plaza's own records: the XP
 * ledger, focus blocks and the streak. The "My stats" and "Weekly goals" tiles read it.
 */
export const StatsData = z.object({
  week: z.object({ start: isoDate, end: isoDate }),
  /** XP earned this week, as the leaderboard counts it. */
  xp: z.int(),
  /** Items finished this week. */
  finished: z.int().nonnegative(),
  /** Finished items that had a due date. The on-time rate is out of these. */
  targeted: z.int().nonnegative(),
  /** Share of `targeted` finished on time, 0 to 1; null when none had a due date. */
  on_time_rate: z.number().min(0).max(1).nullable(),
  /** Minutes of counted focus blocks this week. */
  focus_minutes: z.int().nonnegative(),
  /** Current work-day streak. */
  streak: z.int().nonnegative(),
});
export type StatsData = z.infer<typeof StatsData>;

export const KANBAN_GROUPS = ["backlog", "unstarted", "started", "completed"] as const;
export const KanbanGroup = z.enum(KANBAN_GROUPS);
export type KanbanGroup = z.infer<typeof KanbanGroup>;

/** Most cards a kanban column carries; `total` counts the rest. */
export const KANBAN_COLUMN_MAX = 20;

/**
 * Your Space work as columns by state group. The open columns come from Contract 2's open items;
 * `completed` is what you finished this week, from Plaza's XP ledger (Contract 2 lists open items only).
 */
export const KanbanData = z.object({
  columns: z.array(
    z.object({
      group: KanbanGroup,
      total: z.int().nonnegative(),
      items: z.array(
        z.object({
          ref: z.string(),
          name: z.string(),
          priority: IssuePriority.nullable(),
          project_name: z.string().nullable(),
          target_date: isoDate.nullable(),
        }),
      ),
    }),
  ),
});
export type KanbanData = z.infer<typeof KanbanData>;

export const FEEDS = {
  brand: BrandData,
  tasks: TasksData,
  calendar: CalendarData,
  weather: WeatherData,
  announcements: AnnouncementsData,
  radio: RadioWidgetData,
  stats: StatsData,
  kanban: KanbanData,
} as const;
export type FeedKey = keyof typeof FEEDS;
export type FeedData<K extends FeedKey> = z.infer<(typeof FEEDS)[K]>;

/**
 * Where a widget's data comes from.
 *
 * - `client`: the browser alone (a clock, a timer).
 * - `server`: a feed the server builds per board, so a paired screen with no sign-in shows it too.
 * - `session`: the person's own Plaza APIs, called from the browser. Needs a signed-in person, so
 *   it never goes on a room board.
 * - `host`: one of the host's (Space's) own features. The host renders it from its own session;
 *   Plaza only knows its id and sizes. Home hides a host tile the host gives no renderer for; a
 *   display that runs outside Space (a paired screen) says it needs Space. Never on a room board.
 */
export type WidgetSource =
  | { kind: "client" }
  | { kind: "server"; feed: FeedKey }
  | { kind: "session" }
  | { kind: "host" };

export type WidgetDef = {
  name: string;
  description: string;
  /**
   * The smallest and largest tile, in grid cells. Every width and height in between is allowed,
   * so a tile can be resized one cell at a time; the renderer adapts by size class (`sizeClass`).
   */
  minSize: TileSize;
  maxSize: TileSize;
  /** Between `minSize` and `maxSize`. Used when a tile is added. */
  defaultSize: TileSize;
  /** Every field has a default, so `{}` is valid options. */
  options: z.ZodObject;
  source: WidgetSource;
  surfaces: readonly Surface[];
  /** The admin switch the widget needs; null when it is always on. Off hides it everywhere. */
  feature: PlazaFeature | null;
  /** A second switch that also turns it on. */
  or?: PlazaFeature;
  /** No longer offered; a board that has it keeps it. */
  retired?: true;
  /** Shown on room boards. A room has no owner, so nothing personal may appear. */
  roomSafe: boolean;
};

const noOptions = z.object({});
const BOTH = ["home", "display"] as const satisfies readonly Surface[];
const session = { source: { kind: "session" }, surfaces: BOTH, roomSafe: false, options: noOptions } as const;
const host = {
  source: { kind: "host" },
  surfaces: BOTH,
  roomSafe: false,
  options: noOptions,
  feature: null,
} as const;

export const WIDGETS = {
  clock: {
    name: "Clock",
    description: "Time and date. Runs on the screen, never needs the network.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    options: z.object({
      seconds: z.boolean().default(false).describe("Show seconds"),
      date: z.boolean().default(true).describe("Show the date"),
    }),
    source: { kind: "client" },
    surfaces: BOTH,
    feature: null,
    roomSafe: true,
  },
  logo: {
    name: "Company logo",
    description: "PT Paradise Perkasa logo.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "server", feed: "brand" },
    surfaces: ["display"],
    feature: null,
    roomSafe: true,
  },
  tasks: {
    name: "My tasks",
    description: "Open Space items assigned to you, closest due date first.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "1x2",
    options: z.object({ limit: z.int().min(1).max(10).default(10).describe("Most items to list") }),
    source: { kind: "server", feed: "tasks" },
    surfaces: BOTH,
    feature: null,
    roomSafe: false,
  },
  calendar: {
    name: "Calendar",
    description: "This month, with your due dates and office holidays.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "1x1",
    options: noOptions,
    source: { kind: "server", feed: "calendar" },
    surfaces: BOTH,
    feature: null,
    roomSafe: true,
  },
  weather: {
    name: "Weather",
    description: "Now and the next hours, from Open-Meteo.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "1x1",
    options: z.object({
      label: z.string().trim().min(1).max(40).default("Tangerang").describe("Place name"),
      lat: z.number().min(-90).max(90).default(-6.1783).describe("Latitude"),
      lon: z.number().min(-180).max(180).default(106.6319).describe("Longitude"),
    }),
    source: { kind: "server", feed: "weather" },
    surfaces: BOTH,
    feature: null,
    roomSafe: true,
  },
  timer: {
    name: "Timer",
    description: "A countdown you start and pause on the screen.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "1x1",
    options: z.object({ minutes: z.int().min(1).max(180).default(25).describe("Minutes") }),
    source: { kind: "client" },
    surfaces: BOTH,
    feature: null,
    roomSafe: true,
  },
  countdown: {
    name: "Countdown",
    description: "Time left until closing time, which follows the office hours, or until a fixed time.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "1x1",
    options: z.object({
      label: z.string().trim().min(1).max(40).default(COUNTDOWN_LABEL).describe("Label"),
      // "office" follows `officeClose`; a fixed HH:MM stays valid so stored boards keep parsing.
      until: z
        .union([z.literal("office"), clockTime])
        .default("office")
        .describe("Until (HH:MM, or office)"),
    }),
    source: { kind: "client" },
    surfaces: BOTH,
    feature: null,
    roomSafe: true,
  },
  announcements: {
    name: "Announcements",
    description: "Office announcements.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    options: noOptions,
    source: { kind: "server", feed: "announcements" },
    surfaces: ["display"],
    feature: null,
    roomSafe: true,
  },
  radio: {
    name: "Radio",
    description: "What a radio room is playing, with synced lyrics.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x2",
    options: z.object({
      // `input` tells the board editor to offer a room picker instead of a text box.
      room: StationId.default(DEFAULT_STATION).meta({ input: "radio-room", description: "Room" }),
    }),
    source: { kind: "server", feed: "radio" },
    surfaces: BOTH,
    feature: "radio",
    roomSafe: true,
  },
  stats: {
    name: "My stats",
    description: "Your week: XP, items finished, on-time rate, focus minutes and streak.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    options: noOptions,
    source: { kind: "server", feed: "stats" },
    surfaces: BOTH,
    feature: "arena",
    roomSafe: false,
  },
  kpi: {
    name: "Weekly goals",
    description: "Your own targets for the week: items finished, on-time rate and focus minutes.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    options: z.object({
      items: z.int().min(1).max(100).default(5).describe("Items to finish a week"),
      on_time: z.int().min(0).max(100).default(80).describe("On time, percent"),
      focus_minutes: z.int().min(0).max(3000).default(600).describe("Focus minutes a week"),
    }),
    source: { kind: "server", feed: "stats" },
    surfaces: BOTH,
    feature: "arena",
    roomSafe: false,
  },
  kanban: {
    name: "Kanban",
    description: "Your Space items in columns by state. Read only; open a card to work on it in Space.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "4x2",
    options: noOptions,
    source: { kind: "server", feed: "kanban" },
    surfaces: BOTH,
    feature: null,
    roomSafe: false,
  },
  focus: {
    ...session,
    name: "Focus timer",
    description: "Start, pause and finish a focus block without leaving the board.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: "focus",
  },
  streak: {
    ...session,
    name: "Streak",
    description: "Your work-day streak and this week; the heatmap at the widest size.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: null,
  },
  xp: {
    ...session,
    name: "XP and class",
    description: "Season XP and progress to the next flange class.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: "arena",
  },
  leaderboard: {
    ...session,
    name: "Leaderboard",
    description: "This week's top five, and where you stand.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x2",
    feature: "arena",
  },
  badges: {
    ...session,
    name: "Achievements",
    description: "The achievements you pinned to your profile, or your latest.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: "arena",
  },
  daily_pack: {
    ...session,
    name: "Daily pack",
    description: "Claim your free daily card pack, see your streak and the time until the next one.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: "arena",
  },
  games: {
    ...session,
    name: "Daily games",
    description: "Today's daily games and the Daily SAP, and whether you've played.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: "games",
    or: "sap-lab",
  },
  sap: {
    ...session,
    name: "Daily SAP",
    description: "Today's Daily SAP.",
    // On the daily games widget since 2.48. Tiles people already have stay.
    retired: true,
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: "sap-lab",
  },
  lobby: {
    ...session,
    name: "Lobby",
    description: "Who is in the lobby right now.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x1",
    feature: "lobby",
  },
  // Space's own features. For Space's home widgets the key after `host:` is Space's widget key
  // (THomeWidgetKeys); the rest are other Space features. Each default is full width or half width
  // at two rows, so `hostTiles` can pair them.
  "host:needs_attention": {
    ...host,
    name: "Needs attention",
    description: "Work items that need you: overdue, due soon, waiting on your review.",
    minSize: "2x1",
    maxSize: "4x4",
    defaultSize: "4x2",
  },
  "host:quick_links": {
    ...host,
    name: "Quick links",
    description: "Your links and the ones shared with you.",
    minSize: "2x1",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
  "host:recents": {
    ...host,
    name: "Recents",
    description: "Work items, pages and projects you opened lately.",
    minSize: "2x2",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
  "host:my_stickies": {
    ...host,
    name: "Stickies",
    description: "Your sticky notes. Write a new one right here.",
    minSize: "2x2",
    maxSize: "4x4",
    defaultSize: "4x2",
  },
  "host:announcements": {
    ...host,
    name: "Announcements",
    description: "The latest posts in the company announcements channel.",
    minSize: "2x1",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
  "host:changelog": {
    ...host,
    name: "What's new",
    description: "The latest Space release notes.",
    minSize: "2x1",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
  "host:my_work": {
    ...host,
    name: "My work",
    description: "Open work items assigned to you, with state and priority.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
  "host:inbox": {
    ...host,
    name: "Inbox",
    description: "Unread notifications and the latest few.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
  "host:favorites": {
    ...host,
    name: "Favorites",
    description: "Your favorite projects, pages and views, as in the sidebar.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
  "host:cycles": {
    ...host,
    name: "Active cycles",
    description: "How far the cycles running now have come.",
    minSize: "1x1",
    maxSize: "4x4",
    defaultSize: "2x2",
  },
} as const satisfies Record<string, WidgetDef>;

export type WidgetKey = keyof typeof WIDGETS;
export const WIDGET_KEYS = Object.keys(WIDGETS) as WidgetKey[];
export const WidgetKey = z.enum(WIDGET_KEYS as [WidgetKey, ...WidgetKey[]]);

/** The host's own home widgets (`host:<Space widget key>`), in registry order. */
export type HostWidgetKey = Extract<WidgetKey, `host:${string}`>;
export const HOST_WIDGET_KEYS = WIDGET_KEYS.filter((key): key is HostWidgetKey => key.startsWith("host:"));
export const isHostWidget = (key: string): key is HostWidgetKey => (HOST_WIDGET_KEYS as string[]).includes(key);

/**
 * Widgets that were renamed, merged or replaced. Saved boards are read through this, so an old
 * tile keeps working. Plaza's Notes (and Reminders before it) gave way to Space's Stickies on
 * Home; `migrateTiles` drops them from a display.
 */
export const LEGACY_WIDGETS: Readonly<Record<string, WidgetKey>> = {
  reminders: "host:my_stickies",
  notes: "host:my_stickies",
};

/** What a surface's grid can be. A display picks its own size inside these; Home is always `HOME_GRID`. */
export type GridLimits = { cols: { min: number; max: number }; rows: { min: number; max: number } };

export const HOME_GRID = { cols: 4, rows: 24 } as const;
/** Columns Home collapses to on a phone. */
export const HOME_PHONE_COLS = 2;
export const HOME_MAX_TILES = 24;

/** Whether a widget shows for a caller with these enabled features (`null`: no claim, all on). */
export const widgetOn = (def: Pick<WidgetDef, "feature" | "or">, isOn: (feature: string) => boolean): boolean =>
  def.feature === null || isOn(def.feature) || (def.or !== undefined && isOn(def.or));

/** The widgets a surface offers, in registry order. */
export const catalogFor = (surface: Surface, isOn: (feature: string) => boolean = () => true): WidgetKey[] =>
  WIDGET_KEYS.filter((key) => {
    const def: WidgetDef = WIDGETS[key];
    return !def.retired && def.surfaces.includes(surface) && widgetOn(def, isOn);
  });

export type CellSize = { w: number; h: number };

/** A widget's size range in cells, narrowed to a grid when one is given (a tile can't be wider than the grid). */
export function sizeRange(widget: WidgetKey, grid?: { cols: number; rows: number }): { min: CellSize; max: CellSize } {
  const def: WidgetDef = WIDGETS[widget];
  const min = sizeOf(def.minSize);
  const max = sizeOf(def.maxSize);
  if (!grid) return { min, max };
  return { min, max: { w: Math.min(max.w, grid.cols), h: Math.min(max.h, grid.rows) } };
}

/** Whether a widget may be `w` by `h` cells. */
export function sizeAllowed(widget: WidgetKey, w: number, h: number): boolean {
  const { min, max } = sizeRange(widget);
  return Number.isInteger(w) && Number.isInteger(h) && w >= min.w && w <= max.w && h >= min.h && h <= max.h;
}

/** `want` pulled into the widget's range (and the grid, when given). */
export function clampSize(widget: WidgetKey, want: CellSize, grid?: { cols: number; rows: number }): CellSize {
  const { min, max } = sizeRange(widget, grid);
  const fit = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), Math.round(value)));
  return { w: fit(want.w, min.w, max.w), h: fit(want.h, min.h, max.h) };
}

/** Every size the widget allows that fits the grid, smallest area first. At most 16. */
export function allowedSizes(widget: WidgetKey, grid?: { cols: number; rows: number }): CellSize[] {
  const { min, max } = sizeRange(widget, grid);
  const sizes: CellSize[] = [];
  for (let h = min.h; h <= max.h; h++) for (let w = min.w; w <= max.w; w++) sizes.push({ w, h });
  return sizes.sort((a, b) => a.w * a.h - b.w * b.h || a.w - b.w);
}

/** Registry invariants the type system can't express. Server boot and tests call this. */
export function registryProblems(
  widgets: Record<string, WidgetDef> = WIDGETS,
  grids: readonly { cols: number; rows: number }[] = [HOME_GRID, { cols: 4, rows: 3 }, { cols: 3, rows: 4 }],
): string[] {
  const problems: string[] = [];
  for (const [key, def] of Object.entries(widgets)) {
    const min = sizeOf(def.minSize);
    const max = sizeOf(def.maxSize);
    const def0 = sizeOf(def.defaultSize);
    if (min.w > max.w || min.h > max.h) problems.push(`${key}: min size ${def.minSize} is bigger than ${def.maxSize}`);
    if (def0.w < min.w || def0.w > max.w || def0.h < min.h || def0.h > max.h)
      problems.push(`${key}: default size ${def.defaultSize} is not allowed`);
    for (const size of [def.minSize, def.maxSize]) {
      const { w, h } = sizeOf(size);
      if (!grids.some(({ cols, rows }) => w <= cols && h <= rows)) problems.push(`${key}: ${size} fits no grid`);
    }
    if (!def.options.safeParse({}).success) problems.push(`${key}: options need a default for every field`);
    if (def.source.kind === "session" && def.roomSafe) problems.push(`${key}: a session widget can't be room safe`);
    if (def.surfaces.length === 0) problems.push(`${key}: shows on no surface`);
    const isHost = def.source.kind === "host";
    if (isHost !== key.startsWith("host:")) problems.push(`${key}: host widgets, and only they, are named host:<key>`);
    if (isHost && def.roomSafe) problems.push(`${key}: a host widget needs a Space session, so it can't be room safe`);
    // The host's widgets need room to work, so they may start above 1x1; snapSize then grows a smaller stored tile.
    if (!isHost && def.minSize !== "1x1") problems.push(`${key}: needs 1x1, so a stored tile can always shrink to fit`);
  }
  return problems;
}

/** A tile key from a saved board, read through `LEGACY_WIDGETS`. */
const StoredWidgetKey = z.preprocess(
  (value) => (typeof value === "string" ? (LEGACY_WIDGETS[value] ?? value) : value),
  WidgetKey,
);

export const LayoutTile = z.object({
  id: z.string().min(1).max(40),
  widget: StoredWidgetKey,
  // Bounds no saved board could pass: the widest grid is MAX_TILE_SPAN columns, the tallest HOME_GRID.rows.
  x: z
    .int()
    .min(0)
    .max(MAX_TILE_SPAN - 1),
  y: z
    .int()
    .min(0)
    .max(HOME_GRID.rows - 1),
  w: z.int().min(1).max(MAX_TILE_SPAN),
  h: z.int().min(1).max(MAX_TILE_SPAN),
  options: z.record(z.string(), z.unknown()).default({}),
  /**
   * Home only: switched off in "Customize". The tile keeps its place and size, so switching it on
   * puts it back; until then Home draws the board as if it weren't there.
   */
  hidden: z.boolean().optional(),
});
export type LayoutTile = z.infer<typeof LayoutTile>;

/**
 * The size a stored tile takes when its own is no longer allowed: pulled into the widget's range.
 * Boards saved when widgets had a few preset sizes are always inside the range (each preset is),
 * so they come back unchanged. A tile only grows when it is below a host widget's minimum; Home
 * packs a board again when that makes tiles overlap (`migrateTiles`).
 */
export function snapSize(widget: WidgetKey, w: number, h: number): CellSize {
  return sizeAllowed(widget, w, h) ? { w, h } : clampSize(widget, { w, h });
}

/**
 * The old stock Countdown (17:00, "Until 17:00 dispatch", or either left at its default) follows
 * the office hours now. A tile somebody edited, with its own time or label, is left alone.
 */
function migrateCountdown(tile: LayoutTile): LayoutTile {
  const { label, until } = tile.options;
  const stockLabel = label === undefined || label === OLD_COUNTDOWN_LABEL;
  // Nothing stored for `until` parses to "office" by itself, so only a custom label needs care.
  if (until === undefined && !stockLabel) return { ...tile, options: { ...tile.options, until: "17:00" } };
  if (until === "17:00" && stockLabel)
    return { ...tile, options: { ...tile.options, until: "office", label: COUNTDOWN_LABEL } };
  if (until === undefined && label === OLD_COUNTDOWN_LABEL)
    return { ...tile, options: { ...tile.options, label: COUNTDOWN_LABEL } };
  return tile;
}

/**
 * Tiles from storage for `surface`, renamed through `LEGACY_WIDGETS`, minus any whose widget no
 * longer exists or can't go on that surface (and retired Notes on a display), and minus a second tile of the same host widget, at a
 * size the widget still allows (`snapSize`). A Home tile that had to grow is packed again so
 * nothing overlaps. Stored boards are read through this so a registry change never breaks one.
 */
export function migrateTiles(tiles: readonly { widget: string }[], surface: Surface): LayoutTile[] {
  const hosts = new Set<string>();
  const migrated = tiles.flatMap((tile) => {
    const parsed = LayoutTile.safeParse(tile);
    if (!parsed.success) return [];
    const def: WidgetDef = WIDGETS[parsed.data.widget];
    if (!def.surfaces.includes(surface)) return [];
    // A retired Plaza widget lives on as a host widget on Home only: a display had no session for it.
    if (surface !== "home" && def.source.kind === "host" && tile.widget in LEGACY_WIDGETS) return [];
    if (def.source.kind === "host") {
      if (hosts.has(parsed.data.widget)) return [];
      hosts.add(parsed.data.widget);
    }
    const data = parsed.data.widget === "countdown" ? migrateCountdown(parsed.data) : parsed.data;
    return [{ ...data, ...snapSize(data.widget, data.w, data.h) }];
  });
  const clash = migrated.some((a, i) => migrated.slice(i + 1).some((b) => overlaps(a, b)));
  return surface === "home" && clash ? packDense(migrated, HOME_GRID.cols) : migrated;
}

/** Where a layout problem is: a display orientation, or Home. */
export type BoardPlace = "landscape" | "portrait" | "home";

export type LayoutProblem = { where: BoardPlace } & (
  | { code: "grid_size"; cols: number; rows: number }
  | { code: "too_many"; max: number }
  | { code: "duplicate_id"; tile: string }
  | { code: "out_of_bounds"; tile: string }
  | { code: "overlap"; tile: string; other: string }
  | { code: "size_not_allowed"; tile: string; size: string }
  | { code: "bad_options"; tile: string; issues: string[] }
  | { code: "not_room_safe"; tile: string }
  | { code: "wrong_surface"; tile: string }
);

const PLACE_NAME: Record<BoardPlace, string> = { landscape: "Landscape", portrait: "Portrait", home: "Home" };

export function describeLayoutProblem(
  problem: LayoutProblem,
  tiles: readonly LayoutTile[],
  limits?: GridLimits,
): string {
  const where = PLACE_NAME[problem.where];
  const name = (id: string) => {
    const tile = tiles.find((t) => t.id === id);
    return tile ? WIDGETS[tile.widget].name : id;
  };
  switch (problem.code) {
    case "grid_size":
      return limits
        ? `${where}: a ${problem.cols}×${problem.rows} grid doesn't fit; use ${limits.cols.min} to ${limits.cols.max} columns and ${limits.rows.min} to ${limits.rows.max} rows.`
        : `${where}: a ${problem.cols}×${problem.rows} grid doesn't fit.`;
    case "too_many":
      return `${where}: at most ${problem.max} widgets.`;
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
    case "wrong_surface":
      return `${where}: ${name(problem.tile)} can't go here.`;
  }
}

/**
 * Check tiles against a grid, the registry and where they go. On success the tiles' options are
 * parsed, with defaults filled in.
 */
export function checkTiles(
  tiles: readonly LayoutTile[],
  grid: { cols: number; rows: number },
  at: { where: BoardPlace; surface: Surface; roomBoard: boolean },
): { tiles: LayoutTile[]; problems: LayoutProblem[] } {
  const problems: LayoutProblem[] = [];
  const where = { where: at.where };
  const ids = new Set<string>();
  const owner = new Map<string, string>();
  const parsed: LayoutTile[] = [];
  for (const tile of tiles) {
    const def: WidgetDef = WIDGETS[tile.widget];
    if (ids.has(tile.id)) problems.push({ ...where, code: "duplicate_id", tile: tile.id });
    ids.add(tile.id);

    if (!sizeAllowed(tile.widget, tile.w, tile.h))
      problems.push({ ...where, code: "size_not_allowed", tile: tile.id, size: `${tile.w}x${tile.h}` });
    if (!def.surfaces.includes(at.surface) || (tile.hidden && at.surface !== "home"))
      problems.push({ ...where, code: "wrong_surface", tile: tile.id });
    if (at.roomBoard && !def.roomSafe) problems.push({ ...where, code: "not_room_safe", tile: tile.id });

    const options = def.options.safeParse(tile.options);
    if (!options.success) {
      problems.push({
        ...where,
        code: "bad_options",
        tile: tile.id,
        issues: options.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`),
      });
    } else {
      parsed.push({ ...tile, options: options.data });
    }

    if (tile.x + tile.w > grid.cols || tile.y + tile.h > grid.rows) {
      problems.push({ ...where, code: "out_of_bounds", tile: tile.id });
      continue;
    }
    const reported = new Set<string>();
    for (let y = tile.y; y < tile.y + tile.h; y++) {
      for (let x = tile.x; x < tile.x + tile.w; x++) {
        const other = owner.get(`${x},${y}`);
        if (other && !reported.has(other)) {
          problems.push({ ...where, code: "overlap", tile: tile.id, other });
          reported.add(other);
        }
        owner.set(`${x},${y}`, tile.id);
      }
    }
  }
  return { tiles: parsed, problems };
}

/** Host widget keys from a saved board; keys the registry no longer has are dropped, not refused. */
const SeenHosts = z.preprocess(
  (value) => (Array.isArray(value) ? value.filter((key) => typeof key === "string" && isHostWidget(key)) : value),
  z.array(z.enum(HOST_WIDGET_KEYS as [HostWidgetKey, ...HostWidgetKey[]])),
);

/**
 * Plaza Home's board: one grid `HOME_GRID.cols` wide that grows down. Phones reflow it (`reflow`).
 * `seen_hosts` lists the host widgets this layout already had its chance to show: a host widget
 * not in it, and not on the board, is added once by `withHostTiles`. Missing means none.
 */
export const HomeBoard = z.object({
  tiles: z.array(LayoutTile).max(HOME_MAX_TILES),
  seen_hosts: SeenHosts.optional(),
});
export type HomeBoard = z.infer<typeof HomeBoard>;

export type CheckedHome = { ok: true; board: HomeBoard } | { ok: false; problems: LayoutProblem[] };

export function checkHome(board: HomeBoard): CheckedHome {
  if (board.tiles.length > HOME_MAX_TILES)
    return { ok: false, problems: [{ where: "home", code: "too_many", max: HOME_MAX_TILES }] };
  const { tiles, problems } = checkTiles(board.tiles, HOME_GRID, { where: "home", surface: "home", roomBoard: false });
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, board: board.seen_hosts ? { tiles, seen_hosts: [...new Set(board.seen_hosts)] } : { tiles } };
}

const homeTile = (widget: WidgetKey, x: number, y: number, w: number, h: number): LayoutTile => ({
  id: widget,
  widget,
  x,
  y,
  w,
  h,
  options: {},
});

/**
 * A new person's Home, a bento of four columns with no empty cell: your week as the big tile,
 * streak and XP beside it over the focus timer, the radio with games and the week's top five,
 * your work items across the full width, then the weather and goals. Tiles whose feature is off are
 * left out when it renders, and `packDense` fills the holes they leave.
 */
export const DEFAULT_HOME: HomeBoard = {
  tiles: [
    homeTile("stats", 0, 0, 2, 2),
    homeTile("streak", 2, 0, 1, 1),
    homeTile("xp", 3, 0, 1, 1),
    homeTile("focus", 2, 1, 2, 1),
    homeTile("radio", 0, 2, 2, 2),
    homeTile("games", 2, 2, 2, 1),
    homeTile("leaderboard", 2, 3, 2, 1),
    homeTile("kanban", 0, 4, 4, 2),
    homeTile("weather", 0, 6, 2, 1),
    homeTile("kpi", 2, 6, 2, 1),
  ],
};

export const TileFeed = z.discriminatedUnion("status", [
  /** `stale` is true when the source failed and this is the last good value. */
  z.object({ status: z.literal("ok"), as_of: isoDateTime, stale: z.boolean(), data: z.unknown() }),
  z.object({ status: z.literal("unavailable"), reason: z.string() }),
]);
export type TileFeed = z.infer<typeof TileFeed>;

/**
 * `GET /api/boards/home`: your Home layout and the data of its server-fed tiles. Client and
 * session tiles have no entry. `version` is 0 until you save one.
 */
export const HomeFeed = z.object({
  board: HomeBoard,
  version: z.int().nonnegative(),
  generated_at: isoDateTime,
  tiles: z.record(z.string(), TileFeed),
});
export type HomeFeed = z.infer<typeof HomeFeed>;

/** `PUT /api/boards/home` answers this; so does `DELETE` (back to the default). */
export const SavedHome = z.object({ board: HomeBoard, version: z.int().nonnegative() });
export type SavedHome = z.infer<typeof SavedHome>;
