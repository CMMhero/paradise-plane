import type { LobbyRoomDef, SeasonId } from "@plaza/contracts";
import { canvasSize, paintRoom, roomHasSky } from "./room-art";
import { paintSeasonDecor } from "./season-decor";
import { skyBucket, type Weather } from "./sky";

/**
 * The room's still layer, cached at exactly the scale it is shown at (device pixels per lobby unit,
 * the camera zoom times the device pixel ratio), so each frame copies it one to one: one
 * `drawImage`, crisp, nothing painted per frame. It is painted again only when
 *
 * - the zoom has settled on a new scale for `SETTLE_MS` (a pinch or a zoom glide repaints once, at
 *   the end, and shows the old layer scaled meanwhile), or
 * - the office sun has moved on a bucket (`skyBucket`, every ten office minutes), in a room the
 *   time of day reaches; windowless rooms keep steady light and never repaint for it.
 *
 * A layer never grows past `LAYER_CAPS`: at a bigger zoom it is painted at the cap and scaled up.
 */

export const LAYER_CAPS = { maxSide: 4096, maxPixels: 8_000_000 } as const;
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

export type LayerFrame = { image: CanvasImageSource; scale: number };

/** What drawScene draws the room from (lobby-draw.ts). */
export type RoomArt = { frame(k: number, now: number): LayerFrame };

export type LayerOptions = {
  season?: SeasonId | null;
  /** Today's weather, read when the layer paints (clouds soften the sun's shadows). */
  weather?: () => Weather | undefined;
  /** The painter, replaceable in tests. Defaults to the room (and season decor) at `scale`. */
  paint?: (scale: number, at: number, weather: Weather | undefined) => CanvasImageSource;
  caps?: LayerCaps;
};

export class RoomLayer implements RoomArt {
  private image: CanvasImageSource | null = null;
  private scale = 0;
  private light = "";
  private pending: { scale: number; since: number } | null = null;
  private mask: HTMLCanvasElement | null = null;
  /** How many times the layer was painted, for tests and the bench. */
  builds = 0;
  /** Milliseconds the last paint took. */
  lastBuildMs = 0;

  private readonly room: LobbyRoomDef;
  private readonly options: LayerOptions;

  constructor(room: LobbyRoomDef, options: LayerOptions = {}) {
    this.room = room;
    this.options = options;
  }

  private lightKey(now: number, weather: Weather | undefined): string {
    return roomHasSky(this.room) ? skyBucket(now, weather) : "steady";
  }

  private paint(scale: number, now: number, weather: Weather | undefined): CanvasImageSource {
    if (this.options.paint) return this.options.paint(scale, now, weather);
    const base = paintRoom(this.room, { scale, at: now, weather });
    const season = this.options.season;
    if (!season) return base;
    this.mask ??= paintRoom(this.room, { flat: true });
    return paintSeasonDecor(this.room, season, base, this.mask);
  }

  private build(scale: number, now: number, weather: Weather | undefined) {
    const started = typeof performance === "undefined" ? 0 : performance.now();
    this.image = this.paint(scale, now, weather);
    this.scale = scale;
    this.light = this.lightKey(now, weather);
    this.pending = null;
    this.builds += 1;
    this.lastBuildMs = typeof performance === "undefined" ? 0 : performance.now() - started;
  }

  /** The image to draw for display scale `k` at `now`, and the scale it was painted at. */
  frame(k: number, now: number): LayerFrame {
    const target = layerScale(this.room.size, k, this.options.caps);
    const weather = this.options.weather?.();
    if (!this.image) {
      this.build(target, now, weather);
      return { image: this.image!, scale: this.scale };
    }
    if (!sameScale(this.scale, target)) {
      if (!this.pending || !sameScale(this.pending.scale, target)) this.pending = { scale: target, since: now };
      else if (now - this.pending.since >= SETTLE_MS) this.build(target, now, weather);
    } else {
      this.pending = null;
      if (this.light !== this.lightKey(now, weather)) this.build(target, now, weather);
    }
    return { image: this.image, scale: this.scale };
  }
}

/** Canvas size of a layer for `k`, after the caps (for the bench and tests). */
export const layerSize = (room: LobbyRoomDef, k: number, caps?: LayerCaps) =>
  canvasSize(room, layerScale(room.size, k, caps));
