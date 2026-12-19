import { z } from "zod";
import { Appearance } from "./appearance.ts";
import {
  checkTiles,
  describeLayoutProblem,
  LayoutTile,
  migrateTiles,
  TileFeed,
  type GridLimits,
  type LayoutProblem,
  type WidgetKey,
} from "./widgets.ts";

/**
 * M12 Standby: a docked tablet as a smart display. What a tile can hold comes from the shared
 * widget registry (`widgets.ts`); this file adds what only a display has: orientations, devices,
 * pairing, the night window and auto enter.
 */

export const DeviceKind = z.enum(["pribadi", "ruang"]);
export type DeviceKind = z.infer<typeof DeviceKind>;

const isoDateTime = z.iso.datetime({ offset: true });
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");

/** A screen shows the layout for the way it is held or mounted. */
export const Orientation = z.enum(["landscape", "portrait"]);
export type Orientation = z.infer<typeof Orientation>;

export const GRID_LIMITS: Record<Orientation, GridLimits> = {
  landscape: { cols: { min: 2, max: 4 }, rows: { min: 2, max: 3 } },
  portrait: { cols: { min: 1, max: 3 }, rows: { min: 2, max: 4 } },
};

export const NightWindow = z.object({ start: clockTime, end: clockTime });
export type NightWindow = z.infer<typeof NightWindow>;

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
  /**
   * The owner's Space look, for a paired screen that has no Space session. Set by the server from
   * what the owner's browser sends (see `appearance.ts`); null or missing is Space's neutral
   * default, which is what a room board always gets.
   */
  appearance: Appearance.nullish().catch(undefined),
});
export type StandbyBoard = z.infer<typeof StandbyBoard>;

export function describeProblem(problem: LayoutProblem, board: StandbyBoard): string {
  const tiles = problem.where === "home" ? [] : board.layouts[problem.where].tiles;
  return describeLayoutProblem(problem, tiles, problem.where === "home" ? undefined : GRID_LIMITS[problem.where]);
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
  const { cols, rows } = GRID_LIMITS[orientation];
  const { grid } = layout;
  const problems: LayoutProblem[] = [];
  if (grid.cols < cols.min || grid.cols > cols.max || grid.rows < rows.min || grid.rows > rows.max) {
    problems.push({ where: orientation, code: "grid_size", cols: grid.cols, rows: grid.rows });
  }
  const checked = checkTiles(layout.tiles, grid, {
    where: orientation,
    surface: "display",
    roomBoard: kind === "ruang",
  });
  return { layout: { ...layout, tiles: checked.tiles }, problems: [...problems, ...checked.problems] };
}

/** A board read from storage, with its tiles migrated (`migrateTiles`). */
export function migrateBoard(board: StandbyBoard): StandbyBoard {
  const layout = (l: StandbyLayout): StandbyLayout => ({ ...l, tiles: migrateTiles(l.tiles, "display") });
  return {
    ...board,
    layouts: { landscape: layout(board.layouts.landscape), portrait: layout(board.layouts.portrait) },
  };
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
 * Starting boards, laid out as a bento: mixed tile sizes, every cell filled. They hold only
 * widgets that show real data today, so a new screen never opens on "coming soon" tiles; those
 * stay pickable in the editor. Portrait is for phones and tall screens.
 */
export const DEFAULT_BOARDS: Record<DeviceKind, StandbyBoard> = {
  pribadi: {
    layouts: {
      landscape: {
        grid: { cols: 4, rows: 3 },
        tiles: [
          tile("clock", 0, 0, 2),
          tile("logo", 2, 0),
          tile("weather", 3, 0),
          tile("tasks", 0, 1, 2, 2),
          tile("calendar", 2, 1, 1, 2),
          tile("countdown", 3, 1),
          tile("timer", 3, 2),
        ],
      },
      portrait: {
        grid: { cols: 2, rows: 4 },
        tiles: [
          tile("clock", 0, 0, 2),
          tile("tasks", 0, 1, 1, 2),
          tile("weather", 1, 1),
          tile("countdown", 1, 2),
          tile("calendar", 0, 3),
          tile("timer", 1, 3),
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
  /** The approver's current look, kept with a personal screen (`appearance.ts`). Room boards ignore it. */
  appearance: Appearance.nullish().catch(undefined),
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
