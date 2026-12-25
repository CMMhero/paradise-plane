import { whenIdle } from "../../lib/when-idle";
import type { LobbyRoomDef } from "@plaza/contracts";
import { canvasEpoch, canvasUsable, onCanvasReset, releaseCanvas, watchCanvas } from "./canvas-reset";
import { reportOnce } from "./draw-guard";
import { paintRoom, roomHasDay } from "./room-art";
import { skyBucket, type Weather } from "./sky";

/**
 * Small pictures of the real rooms, for the full map and the corner map. Each is the room painter
 * (`paintRoom`, the same art the game's still layer copies) at a tiny scale: the tile's own device
 * pixels, never more than `THUMB_CAPS`. A picture is painted once and kept, per room, size and
 * light bucket (`skyBucket` for a room with sky, one steady light for the rest), in a small LRU
 * (`THUMB_MAX`); an evicted or replaced canvas is freed at once (`releaseCanvas`).
 *
 * Painting is lazy and never in a burst: a request joins a queue and one picture is painted at a time,
 * when the page is idle, so the map opens at once and fills in. A paint that throws or comes back unusable
 * (Safari out of canvas memory) reports once and gives `null`; the caller keeps its tint and asks
 * again next time. When the GPU wipes the page's canvases (`canvas-reset.ts`) the cache empties and
 * `peek` finds nothing, so the next request paints afresh.
 */

export const THUMB_CAPS = { maxSide: 1200, maxPixels: 480_000 } as const;
/** Pictures kept at once: a floor of rooms, plus the corner map, plus a little slack. */
export const THUMB_MAX = 24;
/** The device pixel ratio is read at most to here: past it the picture is only heavier. */
export const THUMB_MAX_DPR = 2;

export type ThumbRequest = {
  room: LobbyRoomDef;
  /** The size it is shown at, in CSS pixels. */
  width: number;
  height: number;
  dpr: number;
  now: number;
  weather?: Weather;
};

/** Device pixels per lobby unit for a picture shown `width` CSS pixels wide, after the caps. */
export function thumbScale(
  room: Pick<LobbyRoomDef, "size">,
  width: number,
  dpr: number,
  caps: { maxSide: number; maxPixels: number } = THUMB_CAPS,
): number {
  const { width: w, height: h } = room.size;
  const wanted = (Math.max(1, width) * Math.min(THUMB_MAX_DPR, Math.max(1, dpr))) / w;
  const bySide = caps.maxSide / Math.max(w, h);
  const byArea = Math.sqrt(caps.maxPixels / (w * h));
  return Math.max(0.02, Math.min(wanted, bySide, byArea));
}

/** What identifies a picture: the room, the pixel scale and the light it was painted in. */
export function thumbKey(request: ThumbRequest): string {
  const scale = thumbScale(request.room, request.width, request.dpr);
  const light = roomHasDay(request.room) ? skyBucket(request.now, request.weather) : "steady";
  return `${request.room.id}:${scale.toFixed(4)}:${light}`;
}

type Entry = { image: HTMLCanvasElement; epoch: number };
type Job = { key: string; request: ThumbRequest; listeners: Set<(image: HTMLCanvasElement | null) => void> };

export type ThumbCacheOptions = {
  max?: number;
  /** The painter, replaceable in tests. */
  paint?: (room: LobbyRoomDef, scale: number, request: ThumbRequest) => HTMLCanvasElement;
  /** Runs `step` on a later turn (default: once a frame is out and the page is idle). */
  schedule?: (step: () => void) => void;
};

const NOOP = () => {};

/** The most a picture waits for the page to have a moment. */
const THUMB_WAIT_MS = 400;

/**
 * A picture takes a frame or two to paint, so a run of them back to back held up the room and the panel they are
 * for: each waits for a frame to be out and the page to be idle.
 */
const nextTurn = (step: () => void): void => {
  if (typeof requestAnimationFrame !== "function") return void setTimeout(step, 16);
  requestAnimationFrame(() => void whenIdle(THUMB_WAIT_MS).then(step));
};

export class ThumbCache {
  private readonly entries = new Map<string, Entry>();
  private readonly queue: Job[] = [];
  private pumping = false;
  private readonly max: number;
  private readonly paint: NonNullable<ThumbCacheOptions["paint"]>;
  private readonly schedule: NonNullable<ThumbCacheOptions["schedule"]>;
  /** Pictures painted, for tests. */
  builds = 0;

  constructor(options: ThumbCacheOptions = {}) {
    this.max = options.max ?? THUMB_MAX;
    this.paint =
      options.paint ??
      ((room, scale, request) => paintRoom(room, { scale, at: request.now, weather: request.weather }));
    this.schedule = options.schedule ?? nextTurn;
  }

  /** The kept picture for `request` (and the most recently used now), or null when there is none to copy. */
  peek(request: ThumbRequest): HTMLCanvasElement | null {
    const key = thumbKey(request);
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.epoch !== canvasEpoch() || !canvasUsable(entry.image)) {
      this.drop(key);
      return null;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.image;
  }

  /** The biggest picture kept of a room, whatever it was asked for: good enough to be seen from the next one. */
  any(room: string): HTMLCanvasElement | null {
    let best: HTMLCanvasElement | null = null;
    for (const [key, { image, epoch }] of this.entries)
      if (
        key.startsWith(`${room}:`) &&
        epoch === canvasEpoch() &&
        canvasUsable(image) &&
        image.width > (best?.width ?? 0)
      )
        best = image;
    return best;
  }

  /** Whether `request` waits in the queue. */
  isPending(request: ThumbRequest): boolean {
    const key = thumbKey(request);
    return this.queue.some((job) => job.key === key);
  }

  /**
   * Asks for a picture: `done` gets it once painted (at once if kept, null if the paint failed).
   * Returns the cancel; a job nobody waits for any more is dropped unpainted.
   */
  request(request: ThumbRequest, done?: (image: HTMLCanvasElement | null) => void): () => void {
    const kept = this.peek(request);
    if (kept) {
      done?.(kept);
      return () => {};
    }
    const key = thumbKey(request);
    let job = this.queue.find((candidate) => candidate.key === key);
    if (!job) {
      job = { key, request, listeners: new Set() };
      this.queue.push(job);
    }
    const listener = done ?? NOOP;
    job.listeners.add(listener);
    this.pump();
    const mine = job;
    return () => {
      mine.listeners.delete(listener);
      if (mine.listeners.size === 0) {
        const at = this.queue.indexOf(mine);
        if (at >= 0) this.queue.splice(at, 1);
      }
    };
  }

  private pump(): void {
    if (this.pumping || this.queue.length === 0) return;
    this.pumping = true;
    this.schedule(() => {
      this.pumping = false;
      const job = this.queue.shift();
      if (job) this.run(job);
      this.pump();
    });
  }

  private run(job: Job): void {
    const { request } = job;
    const scale = thumbScale(request.room, request.width, request.dpr);
    let image: HTMLCanvasElement | null = null;
    try {
      image = this.paint(request.room, scale, request);
    } catch (error) {
      reportOnce("room thumb paint", error);
    }
    if (image && !canvasUsable(image)) {
      releaseCanvas(image);
      image = null;
    }
    if (image) {
      watchCanvas(image);
      this.entries.set(job.key, { image, epoch: canvasEpoch() });
      this.builds += 1;
      while (this.entries.size > this.max) this.drop(this.entries.keys().next().value as string);
    }
    for (const listener of job.listeners) listener(image);
  }

  private drop(key: string): void {
    const entry = this.entries.get(key);
    if (entry) releaseCanvas(entry.image);
    this.entries.delete(key);
  }

  /** Frees every picture (the GPU wiped them, or the map is gone for good). Waiting jobs stay queued. */
  clear(): void {
    for (const key of this.entries.keys()) this.drop(key);
  }

  get size(): number {
    return this.entries.size;
  }
}

/** The one cache the maps share. */
export const thumbs = new ThumbCache();
onCanvasReset(() => thumbs.clear());
