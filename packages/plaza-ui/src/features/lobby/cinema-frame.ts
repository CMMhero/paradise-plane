/** The frame of a picture or clip in cinematic mode: which part of the stage is in it, and how many pixels it gets. Pure. */

export type Size = { width: number; height: number };
export type Rect = { x: number; y: number; w: number; h: number };

/** The guides, widest first; `off` is the whole stage. */
export const FRAMES = [
  { id: "off", label: "Off", ratio: null, name: "No bars" },
  { id: "scope", label: "2.39:1", ratio: 2.39, name: "Film, 2.39 to 1" },
  { id: "wide", label: "16:9", ratio: 16 / 9, name: "Video, 16 to 9" },
  { id: "square", label: "1:1", ratio: 1, name: "Square" },
  { id: "tall", label: "9:16", ratio: 9 / 16, name: "Upright, 9 to 16" },
] as const;
export type FrameId = (typeof FRAMES)[number]["id"];

export const isFrame = (value: unknown): value is FrameId => FRAMES.some((frame) => frame.id === value);

/** The largest rectangle of the frame's shape in the middle of the stage, on whole pixels. */
export function frameRect({ width, height }: Size, id: FrameId): Rect {
  const ratio = FRAMES.find((frame) => frame.id === id)?.ratio ?? null;
  if (ratio === null) return { x: 0, y: 0, w: width, h: height };
  // A bar of a pixel or two is a glitch, not a frame.
  const w = Math.min(width, Math.round(height * ratio));
  const h = Math.min(height, Math.round(width / ratio));
  return { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), w, h };
}

/** What every browser still gives a canvas for: iOS Safari stops at 16.7 million pixels. */
export const PICTURE_CAPS = { side: 8192, pixels: 16_000_000 } as const;

/** Canvas pixels per CSS pixel for a picture `times` the screen's own resolution, inside the caps. */
export function pictureScale(rect: Pick<Rect, "w" | "h">, screenDpr: number, times: 1 | 2): number {
  const asked = Math.max(1, screenDpr || 1) * times;
  const { w, h } = { w: Math.max(1, rect.w), h: Math.max(1, rect.h) };
  return Math.min(asked, PICTURE_CAPS.side / Math.max(w, h), Math.sqrt(PICTURE_CAPS.pixels / (w * h)));
}

/** A clip's longer side at most: full HD, which every phone plays and every encoder keeps up with. */
export const CLIP_SIDE = 1920;

export const clipScale = (rect: Pick<Rect, "w" | "h">, dpr: number): number =>
  Math.min(Math.max(1, dpr || 1), CLIP_SIDE / Math.max(1, rect.w, rect.h));

/** The canvas for `rect` at `scale`; `even` for video, whose encoders refuse odd sides. */
export function canvasFor(rect: Pick<Rect, "w" | "h">, scale: number, even = false): Size {
  const step = even ? 2 : 1;
  const side = (css: number) => Math.max(step, Math.round((css * scale) / step) * step);
  return { width: side(rect.w), height: side(rect.h) };
}

/** The first container and codec this browser can record; null when it cannot. MP4 first: it opens everywhere. */
export const CLIP_TYPES = [
  "video/mp4;codecs=avc1.640028",
  "video/mp4;codecs=avc1.42E01F",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
] as const;
export const clipType = (supported: (type: string) => boolean): string | null =>
  CLIP_TYPES.find((type) => supported(type)) ?? null;

/** `plaza-lobby-2026-12-24-1530-07.png`. */
export function cinemaFileName(mime: string, at: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const ext = mime.startsWith("video/mp4") ? "mp4" : mime.startsWith("video/") ? "webm" : "png";
  return `plaza-lobby-${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}-${p(at.getSeconds())}.${ext}`;
}
