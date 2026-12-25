import type { LobbyRoomDef, LobbyThemeId, SeasonId } from "@plaza/contracts";
import { canvasEpoch, canvasUsable, releaseCanvas, watchCanvas } from "./canvas-reset";
import { reportOnce } from "./draw-guard";
import { paintThemeLayer } from "./lobby-theme";
import {
  canvasSize,
  paintRoom,
  recordRoom,
  roomHasDay,
  type PaintOptions,
  type PartBox,
  type RoomRecord,
} from "./room-art";
import { RoomDetail, type DetailFrame, type DetailView } from "./room-detail";
import { OUTDOOR } from "./room-art-world";
import { paintSeasonDecor } from "./season-decor";
import { sharpClear } from "./sharp-scale";
import { skyAt, skyBucket, type Weather } from "./sky";

/**
 * The room's still layer, cached at exactly the scale it is shown at (device pixels per lobby unit,
 * the camera zoom times the device pixel ratio), so each frame copies it one to one: one
 * `drawImage`, crisp, nothing painted per frame. It is painted again only when
 *
 * - the zoom has settled on a new scale for `SETTLE_MS` (a pinch or a zoom glide repaints once, at
 *   the end, and shows the old layer scaled meanwhile), or
 * - outdoors, the office sun has moved on a bucket (`skyBucket`, every ten office minutes); in a
 *   room with windows, the lamps came on or went off with the dusk (the sun on its floor is a small
 *   layer of its own, light-frame.ts); windowless rooms keep steady light and never repaint, or
 * - the viewer picked another Plaza theme (lobby-theme.ts), whose grade is baked in here.
 *
 * A layer never grows past `LAYER_CAPS`. At a bigger zoom the part on screen is painted again, sharp,
 * in tiles over it (room-detail.ts); the layer is then only what shows until a tile is there, so it is
 * kept at the smaller `COARSE_CAPS` and the two together stay near what the layer alone may hold.
 *
 * It heals itself rather than draw nothing: a layer the GPU wiped (`canvasEpoch` moved on) or whose
 * canvas lost its context is painted again; a paint that threw or came back unusable (no context,
 * the wrong size: what Safari hands out once the page's canvases fill its memory cap) keeps the
 * last good image and tries again shortly, at a smaller scale after repeated failures. A replaced
 * layer's pixels are freed at once (`releaseCanvas`), not left for the garbage collector.
 */

export const LAYER_CAPS = { maxSide: 4096, maxPixels: 8_000_000 } as const;
export const COARSE_CAPS = { maxSide: 4096, maxPixels: 3_000_000 } as const;
export type LayerCaps = { maxSide: number; maxPixels: number };
/** How long the zoom must hold still before the layer is repainted at it. */
export const SETTLE_MS = 220;

/** Two scales are the same when a full-size layer at either lands on the same device pixels. */
export const sameScale = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(a, b);

/** The scale to paint at for display scale `k`: `k` itself, unless that breaks the caps. */
export function layerScale(size: { width: number; height: number }, k: number, caps: LayerCaps = LAYER_CAPS): number {
  const bySide = caps.maxSide / Math.max(size.width, size.height);
  const byArea = Math.sqrt(caps.maxPixels / (size.width * size.height));
  return Math.max(0.05, Math.min(k, bySide, byArea));
}

export type LayerFrame = { image: CanvasImageSource | null; scale: number };

/** What drawScene draws the room from (lobby-draw.ts). */
export type RoomArt = {
  frame(k: number, now: number): LayerFrame;
  /** Sharp tiles over the layer `frame` just gave, for the view in the room's device pixels. */
  detail?(view: DetailView, now: number): DetailFrame;
};

export type LayerOptions = {
  season?: SeasonId | null;
  /** Today's weather, read when the layer paints (clouds soften the sun's shadows). */
  weather?: () => Weather | undefined;
  /** The viewer's Plaza theme, read when the layer checks its light; its grade is baked in. */
  theme?: () => LobbyThemeId;
  /** The painter, replaceable in tests. Defaults to the room (and season decor) at `scale`. */
  paint?: (scale: number, at: number, weather: Weather | undefined) => CanvasImageSource;
  caps?: LayerCaps;
  /** Paint every tile in view at once, for a picture that is saved. */
  eager?: boolean;
};

type StillLook = { season?: SeasonId | null; theme: LobbyThemeId };

/** The room's still picture at `scale`, with its season and theme. */
export function paintStill(
  room: LobbyRoomDef,
  { scale, at, weather, season, theme }: PaintOptions & StillLook & { scale: number },
): HTMLCanvasElement {
  const base = paintRoom(room, { scale, at, weather });
  let out = base;
  if (season) {
    out = paintSeasonDecor(room, season, base);
    if (out !== base) releaseCanvas(base);
  }
  if (theme !== "classic") paintThemeLayer(out, room, theme, scale);
  return out;
}

/** One part of that same picture, from the room written down for `scale`. */
export function paintStillPart(
  room: LobbyRoomDef,
  record: RoomRecord,
  part: PartBox,
  { scale, season, theme }: StillLook & { scale: number },
): HTMLCanvasElement {
  const out = record.paint(part);
  if (season) paintSeasonDecor(room, season, out, { x: part.x, y: part.y, scale });
  if (theme !== "classic") paintThemeLayer(out, room, theme, scale, part.x, part.y);
  return out;
}

/** The wait before trying a failed paint again: doubling from a quarter second, at most eight. */
export const retryDelay = (failures: number): number => Math.min(8_000, 250 * 2 ** Math.max(0, failures - 1));

/** How long a layer that only painted at a reduced scale stays at it before trying full size again. */
export const CEILING_MS = 30_000;

export class RoomLayer implements RoomArt {
  private image: CanvasImageSource | null = null;
  private scale = 0;
  private light = "";
  private epoch = -1;
  private pending: { scale: number; since: number } | null = null;
  private failures = 0;
  private retryAt = -Infinity;
  /** After a paint only worked at a smaller scale: stay at most that big for a while. */
  private ceiling: { scale: number; until: number } | null = null;
  /** How many times the layer was painted, for tests and the bench. */
  builds = 0;
  /** Milliseconds the last paint took. */
  lastBuildMs = 0;

  private readonly room: LobbyRoomDef;
  private readonly options: LayerOptions;

  private readonly tiles: RoomDetail | null;

  constructor(room: LobbyRoomDef, options: LayerOptions = {}) {
    this.room = room;
    this.options = options;
    this.tiles = options.paint
      ? null
      : new RoomDetail(
          room,
          {
            record: (scale, at, weather) => recordRoom(room, { scale, at, weather }),
            part: (record, scale, part) =>
              paintStillPart(room, record, part, {
                scale,
                season: options.season,
                theme: options.theme?.() ?? "classic",
              }),
          },
          { settleMs: SETTLE_MS, eager: options.eager },
        );
  }

  private lightKey(now: number, weather: Weather | undefined): string {
    // Indoors the still light is the lamps', on or off with the dusk: the sun has its own layer (light-frame.ts).
    const light = !roomHasDay(this.room)
      ? "steady"
      : OUTDOOR.has(this.room.id)
        ? skyBucket(now, weather)
        : `lamps${skyAt(now).lampsOn ? 1 : 0}`;
    const theme = this.options.theme?.() ?? "classic";
    return theme === "classic" ? light : `${light}:${theme}`;
  }

  /** The canvases are ours (not a test painter's): they can be checked against the room and freed. */
  private get own(): boolean {
    return !this.options.paint;
  }

  private paint(scale: number, now: number, weather: Weather | undefined): CanvasImageSource {
    if (this.options.paint) return this.options.paint(scale, now, weather);
    const { season, theme } = this.options;
    return paintStill(this.room, { scale, at: now, weather, season, theme: theme?.() ?? "classic" });
  }

  /** A painted image that can be copied: a live context and, for our own canvases, the room's size. */
  private usable(image: CanvasImageSource, scale: number): boolean {
    if (!canvasUsable(image)) return false;
    if (!this.own) return true;
    const want = canvasSize(this.room, scale);
    const got = image as { width?: number; height?: number };
    return got.width === want.width && got.height === want.height;
  }

  /** Paints the layer at `scale`; on failure keeps the last image and schedules a retry. */
  private build(scale: number, now: number, weather: Weather | undefined): void {
    if (now < this.retryAt) return;
    // Repeated failures are most often memory: ask for fewer pixels (drawScene scales it up).
    const at = this.failures >= 2 ? Math.max(0.05, scale / 2 ** Math.min(3, this.failures - 1)) : scale;
    const started = typeof performance === "undefined" ? 0 : performance.now();
    let image: CanvasImageSource | null = null;
    try {
      image = this.paint(at, now, weather);
    } catch (error) {
      reportOnce("room layer paint", error);
    }
    if (!image || !this.usable(image, at)) {
      if (image && this.own) releaseCanvas(image);
      this.failures += 1;
      this.retryAt = now + retryDelay(this.failures);
      return;
    }
    if (at < scale) this.ceiling = { scale: at, until: now + CEILING_MS };
    if (this.own && this.image && this.image !== image) releaseCanvas(this.image);
    this.image = this.own ? watchCanvas(image) : image;
    this.scale = at;
    this.light = this.lightKey(now, weather);
    this.epoch = canvasEpoch();
    this.pending = null;
    this.failures = 0;
    this.retryAt = -Infinity;
    this.builds += 1;
    this.lastBuildMs = typeof performance === "undefined" ? 0 : performance.now() - started;
  }

  /** The image to draw for display scale `k` at `now` (null while none could be painted), and its scale. */
  frame(k: number, now: number): LayerFrame {
    let target = layerScale(this.room.size, k, this.options.caps);
    if (this.tiles && !this.options.caps && target < k) target = layerScale(this.room.size, k, COARSE_CAPS);
    if (this.ceiling && now < this.ceiling.until) target = Math.min(target, this.ceiling.scale);
    else this.ceiling = null;
    const weather = this.options.weather?.();
    // Wiped by a GPU reset, or its context is gone: paint it again now rather than copy a blank.
    if (this.image && (this.epoch !== canvasEpoch() || !canvasUsable(this.image))) {
      if (this.own) releaseCanvas(this.image);
      this.image = null;
      this.retryAt = -Infinity;
    }
    if (!this.image) {
      this.build(target, now, weather);
      return { image: this.image, scale: this.scale };
    }
    if (this.failures > 0) {
      // A repaint failed: keep showing the last good layer and try again when the wait is over.
      this.build(this.pending?.scale ?? target, now, weather);
    } else if (!sameScale(this.scale, target)) {
      if (!this.pending || !sameScale(this.pending.scale, target)) this.pending = { scale: target, since: now };
      else if (now - this.pending.since >= SETTLE_MS) this.build(target, now, weather);
    } else {
      this.pending = null;
      if (this.light !== this.lightKey(now, weather)) this.build(target, now, weather);
    }
    return { image: this.image, scale: this.scale };
  }

  detail(view: DetailView, now: number): DetailFrame {
    if (!this.tiles || !this.image) return { copies: [], covers: false };
    const weather = this.options.weather?.();
    const theme = this.options.theme?.() ?? "classic";
    return this.tiles.frame(view, this.scale, this.lightKey(now, weather), theme, now, weather);
  }

  /** Pixels held: the layer and its tiles. */
  get pixels(): number {
    const { width = 0, height = 0 } = (this.image ?? {}) as { width?: number; height?: number };
    return width * height + (this.tiles?.pixels ?? 0);
  }
  get tileBuilds() {
    return { count: this.tiles?.builds ?? 0, lastMs: this.tiles?.lastBuildMs ?? 0 };
  }

  /** Frees the layer's pixels (the room was left or the canvas unmounted). */
  dispose(): void {
    this.tiles?.dispose();
    // A picture being saved shares the sprites' tiles with the room on screen.
    if (!this.options.eager) sharpClear();
    if (this.own && this.image) releaseCanvas(this.image);
    this.image = null;
    this.pending = null;
  }
}

/** Canvas size of a layer for `k`, after the caps (for the bench and tests). */
export const layerSize = (room: LobbyRoomDef, k: number, caps?: LayerCaps) =>
  canvasSize(room, layerScale(room.size, k, caps));
