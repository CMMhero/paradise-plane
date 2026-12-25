/** The arithmetic of a photo up close: how large it is drawn, how far it zooms and how far it can be moved. */

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
/** `zoom` on top of the fitted size, and how far the photo's middle is from the middle of the stage. */
export type PhotoView = Point & { zoom: number };

export const FITTED: PhotoView = { zoom: 1, x: 0, y: 0 };
/** A small photo is drawn at most this much larger than it is, so it stays a photo and not a blur. */
export const MAX_ENLARGE = 2;
export const MAX_ZOOM = 5;
/** What a double tap goes to. */
export const TAP_ZOOM = 2.5;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The photo as large as the stage allows, whole, and never past `MAX_ENLARGE` times its own size. */
export function fitPhoto(photo: Size, stage: Size): Size {
  if (photo.width <= 0 || photo.height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(stage.width / photo.width, stage.height / photo.height, MAX_ENLARGE);
  return { width: photo.width * scale, height: photo.height * scale };
}

/** Within the zoom range, and moved no further than its own edges: a side that fits the stage stays centered. */
export function heldInside(view: PhotoView, fitted: Size, stage: Size): PhotoView {
  const zoom = clamp(view.zoom, 1, MAX_ZOOM);
  const spareX = Math.max(0, (fitted.width * zoom - stage.width) / 2);
  const spareY = Math.max(0, (fitted.height * zoom - stage.height) / 2);
  // `+ 0`: no negative zero.
  return { zoom, x: clamp(view.x, -spareX, spareX) + 0, y: clamp(view.y, -spareY, spareY) + 0 };
}

/** Zoomed to `zoom` with what is under `at` (from the middle of the stage) staying under it. */
export function zoomAt(view: PhotoView, zoom: number, at: Point): PhotoView {
  const next = clamp(zoom, 1, MAX_ZOOM);
  const by = next / view.zoom;
  return { zoom: next, x: at.x - (at.x - view.x) * by, y: at.y - (at.y - view.y) * by };
}

/** Whether `at` (from the middle of the stage) is on the photo. */
export const onPhoto = (view: PhotoView, fitted: Size, at: Point) =>
  Math.abs(at.x - view.x) <= (fitted.width * view.zoom) / 2 &&
  Math.abs(at.y - view.y) <= (fitted.height * view.zoom) / 2;

const EXTENSION: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
/** `Louis Marco` as `louis-marco.jpg`. */
export const photoFileName = (name: string, type: string) =>
  `${
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "photo"
  }.${EXTENSION[type] ?? "jpg"}`;
