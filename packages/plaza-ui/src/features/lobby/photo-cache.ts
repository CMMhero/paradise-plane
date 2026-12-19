/**
 * Profile photos for the `photo` face. Each URL is loaded once into an <img>; the canvas draws it
 * once it has loaded and draws initials while it loads or when it failed. The canvas may become
 * "tainted" by a photo from another origin: that only stops reading pixels back, which the lobby
 * never does. No `crossOrigin` is set, so Space's asset host needs no CORS headers.
 */

type Slot = { image: HTMLImageElement; state: "loading" | "ready" | "failed"; used: number };

export type PhotoCache = {
  /** The loaded image for `url`, or null while it loads or after it failed. Starts the load on first ask. */
  get(url: string | null): HTMLImageElement | null;
};

export function createPhotoCache({
  createImage = () => new Image(),
  max = 64,
  onLoad,
}: {
  createImage?: () => HTMLImageElement;
  max?: number;
  /** A photo finished loading; the next frame can draw it. */
  onLoad?: () => void;
} = {}): PhotoCache {
  const slots = new Map<string, Slot>();
  let tick = 0;

  const evict = () => {
    if (slots.size <= max) return;
    let oldest: string | null = null;
    let used = Infinity;
    for (const [url, slot] of slots)
      if (slot.used < used) {
        used = slot.used;
        oldest = url;
      }
    if (oldest !== null) slots.delete(oldest);
  };

  return {
    get(url) {
      if (!url) return null;
      tick += 1;
      let slot = slots.get(url);
      if (!slot) {
        const image = createImage();
        const fresh: Slot = { image, state: "loading", used: tick };
        slot = fresh;
        image.decoding = "async";
        image.referrerPolicy = "same-origin";
        image.onload = () => {
          fresh.state = image.naturalWidth > 0 ? "ready" : "failed";
          onLoad?.();
        };
        image.onerror = () => {
          fresh.state = "failed";
        };
        image.src = url;
        slots.set(url, fresh);
        evict();
      }
      slot.used = tick;
      return slot.state === "ready" ? slot.image : null;
    },
  };
}

/** The tab's cache, shared by the room and the customiser preview. */
export const photoCache = createPhotoCache();
