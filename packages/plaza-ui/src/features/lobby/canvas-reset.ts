/**
 * Every picture the lobby paints once and copies each frame (the room layer, figure sprites, stamp
 * and season sprites, fish tanks, the CCTV art) lives in a canvas the GPU may wipe. When the GPU
 * process resets (a driver hiccup, waking from sleep, Android reclaiming a background tab), each
 * accelerated canvas fires `contextlost`, then `contextrestored`, and comes back the same size,
 * blank, and reporting nothing wrong. Copied from then on, the room drew without its furniture and
 * people without their bodies until a refresh (proved in Chromium with `Browser.crashGpuProcess`;
 * see docs/lobby-design.md, "Self-healing draw").
 *
 * So: the big canvases are watched (`watchCanvas`), and either event bumps an epoch and runs every
 * cache's reset (`onCanvasReset`), so the next frame paints everything again.
 */

let epoch = 0;
const resets = new Set<() => void>();
const watched = new WeakSet<object>();

/** Bumped on every reset: a cache built under an older epoch is stale. */
export const canvasEpoch = (): number => epoch;

/** Runs `reset` (a cache clear) whenever the GPU wiped the lobby's canvases. Returns the unsubscribe. */
export function onCanvasReset(reset: () => void): () => void {
  resets.add(reset);
  return () => void resets.delete(reset);
}

/** Drops every cached canvas: the next frame repaints them. */
export function resetCanvases(): void {
  epoch += 1;
  for (const reset of resets) {
    try {
      reset();
    } catch {
      // One cache failing to clear must not keep the others stale.
    }
  }
}

type Watchable = { addEventListener?: (type: string, listener: () => void) => void };

/** Resets every cache when `canvas` loses or regains its GPU context. Idempotent. */
export function watchCanvas<T>(canvas: T): T {
  const target = canvas as Watchable | null;
  if (!target || typeof target.addEventListener !== "function" || watched.has(target)) return canvas;
  watched.add(target);
  target.addEventListener("contextlost", resetCanvases);
  target.addEventListener("contextrestored", resetCanvases);
  return canvas;
}

/**
 * Frees a canvas's pixels now instead of at the next garbage collection. Safari caps the memory all
 * canvases on a page may hold together and hands out null contexts past it, so a room layer (up to
 * 32 MB) left for the collector after every zoom or room change ran the page out.
 */
export function releaseCanvas(image: unknown): void {
  const canvas = image as { width?: number; height?: number } | null;
  if (!canvas || typeof canvas.width !== "number") return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // A transferred or detached canvas: nothing to free.
  }
}

/** True when `image` is a canvas that can still be drawn from: it has a live 2D context and pixels. */
export function canvasUsable(image: unknown): boolean {
  const canvas = image as {
    width?: number;
    height?: number;
    getContext?: (id: "2d") => { isContextLost?: () => boolean } | null;
  } | null;
  if (!canvas || typeof canvas.getContext !== "function") return image != null;
  if (!(canvas.width! > 0 && canvas.height! > 0)) return false;
  let ctx: { isContextLost?: () => boolean } | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    return false;
  }
  return ctx !== null && ctx.isContextLost?.() !== true;
}
