import type { LobbyAvatar } from "@plaza/contracts";

/**
 * The customiser's thumbnail cache. Every tile is a still of the real figure, drawn once into a
 * small canvas of its own and kept here by what it shows, so reopening a tab, switching back and
 * forth or picking a shoe never redraws thirty-six hats. Draws are queued and run in
 * short slices, and only for tiles on screen (the tile asks when it scrolls into view).
 */

/** How much of the figure a thumbnail frames. */
export type ThumbZoom = "all" | "body" | "wear" | "legs" | "head" | "portrait" | "face" | "pet" | "bubble" | "arrival";

/** The look fields each framing can show. Anything else cannot change the picture, so stays out of the key. */
const HEAD_FIELDS = [
  "face",
  "shape",
  "skin",
  "color",
  "ears",
  "eyes",
  "eye_color",
  "brows",
  "nose",
  "mouth",
  "cheeks",
  "beard",
  "hair",
  "hair_color",
  "hat",
  "glasses",
  "extra",
  "face_mask",
  "face_mask_color",
] as const satisfies readonly (keyof LobbyAvatar)[];
const BODY_FIELDS = [
  ...HEAD_FIELDS,
  "outfit",
  "outfit_color",
  "pants",
  "pants_color",
  "shoes",
  "shoes_color",
] as const satisfies readonly (keyof LobbyAvatar)[];
const ZOOM_FIELDS: Record<ThumbZoom, readonly (keyof LobbyAvatar)[]> = {
  face: HEAD_FIELDS,
  head: HEAD_FIELDS,
  /** Shoulders show too. */
  portrait: [...HEAD_FIELDS, "outfit", "outfit_color"],
  legs: ["color", "outfit", "outfit_color", "pants", "pants_color", "shoes", "shoes_color", "extra"],
  body: BODY_FIELDS,
  wear: BODY_FIELDS,
  all: [...BODY_FIELDS, "pet", "pet_coat", "pet_tint", "pet_extra", "pet_size", "aura"],
  pet: ["pet", "pet_coat", "pet_tint", "pet_extra"],
  bubble: ["chat_bubble", "color"],
  arrival: ["arrival", ...BODY_FIELDS],
};

/**
 * The cache key for a thumbnail: framing, size, pixel ratio, and only the
 * look fields that framing can show.
 */
export function thumbKey(look: LobbyAvatar, zoom: ThumbZoom, size: number, dpr: number): string {
  let key = `${zoom}|${size}|${dpr}|`;
  for (const field of ZOOM_FIELDS[zoom]) key += `|${look[field] ?? ""}`;
  return key;
}

/** A least-recently-used map: reading an entry makes it the newest, and past `max` the oldest goes. */
export class Lru<V> {
  private map = new Map<string, V>();
  readonly max: number;
  constructor(max: number) {
    this.max = max;
  }

  get size() {
    return this.map.size;
  }

  get(key: string): V | undefined {
    const value = this.map.get(key);
    if (value === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  has(key: string) {
    return this.map.has(key);
  }

  set(key: string, value: V) {
    this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value as string;
      this.map.delete(oldest);
    }
  }

  keys(): string[] {
    return [...this.map.keys()];
  }

  clear() {
    this.map.clear();
  }
}

/** About 300 tiles at 104x104 device pixels is near 13 MB, a few full tabs at once. */
export const MAX_THUMBS = 300;
const cache = new Lru<CanvasImageSource>(MAX_THUMBS);

/** A drawing for the queue: paint into `ctx`, already `px` device pixels square and cleared. */
export type ThumbPaint = (ctx: CanvasRenderingContext2D, px: number) => void;

type Job = { key: string; px: number; paint: ThumbPaint; waiting: Set<(image: CanvasImageSource | null) => void> };
const queue = new Map<string, Job>();
let scheduled = false;
/** False once a canvas could not be made (tests, very old browsers): every request then answers null at once. */
let canPaint = true;

/** A cached thumbnail, or undefined. Reading it counts as use. */
export function cachedThumb(key: string): CanvasImageSource | undefined {
  return cache.get(key);
}

export const thumbCacheSize = () => cache.size;
export const thumbQueueSize = () => queue.size;

/** Empties the cache and the queue (tests). */
export function clearThumbs() {
  cache.clear();
  queue.clear();
  canPaint = true;
}

function makeCanvas(px: number): { image: CanvasImageSource; ctx: CanvasRenderingContext2D } | null {
  if (typeof OffscreenCanvas === "function") {
    const canvas = new OffscreenCanvas(px, px);
    const ctx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D | null;
    if (ctx) return { image: canvas, ctx };
  }
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  canvas.width = px;
  canvas.height = px;
  return { image: canvas, ctx };
}

/** A still this large or smaller is painted at twice its pixels and scaled down. */
const FINE_BELOW = 540;

/**
 * Paints `job` at double size and scales it down. The art stacks many paints inside one clipped shape; each lays
 * its own half-covered edge pixels over the last, so drawn 1:1 the silhouette ends up hard and stair-stepped.
 */
function run(job: Job): CanvasImageSource | null {
  const made = canPaint ? makeCanvas(job.px) : null;
  if (!made) {
    canPaint = false;
    return null;
  }
  const fine = job.px <= FINE_BELOW ? makeCanvas(job.px * 2) : null;
  try {
    if (fine) {
      job.paint(fine.ctx, job.px * 2);
      made.ctx.imageSmoothingEnabled = true;
      made.ctx.imageSmoothingQuality = "high";
      made.ctx.drawImage(fine.image, 0, 0, job.px, job.px);
    } else job.paint(made.ctx, job.px);
  } catch {
    return null;
  }
  cache.set(job.key, made.image);
  return made.image;
}

/**
 * How long one slice paints. Between two slices the page gets its turn. Not idle time: beside a room that draws
 * every frame a slow computer has none, and tiles came one every quarter of a second.
 */
const SLICE_MS = 8;

function pump() {
  scheduled = false;
  const end = performance.now() + SLICE_MS;
  for (const job of queue.values()) {
    if (performance.now() >= end) break;
    queue.delete(job.key);
    const image = run(job);
    for (const done of job.waiting) done(image);
  }
  if (queue.size > 0) schedule();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(pump, 0);
}

/**
 * Asks for the thumbnail `key`, painted by `paint` at `px` device pixels if it is not cached.
 * `done` gets the image (null when nothing can paint) in a later slice; a cached one comes
 * back at once. Returns a cancel for a tile that leaves the screen or changes before its turn.
 */
export function requestThumb(
  key: string,
  px: number,
  paint: ThumbPaint,
  done: (image: CanvasImageSource | null) => void,
): () => void {
  const hit = cache.get(key);
  if (hit) {
    done(hit);
    return () => {};
  }
  if (!canPaint) {
    done(null);
    return () => {};
  }
  let job = queue.get(key);
  if (!job) {
    job = { key, px, paint, waiting: new Set() };
    queue.set(key, job);
  }
  job.waiting.add(done);
  schedule();
  const mine = job;
  return () => {
    mine.waiting.delete(done);
    if (mine.waiting.size === 0 && queue.get(key) === mine) queue.delete(key);
  };
}
