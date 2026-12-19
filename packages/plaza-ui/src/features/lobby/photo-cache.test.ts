import { describe, expect, test } from "vite-plus/test";
import { createPhotoCache } from "./photo-cache";

/** A stand-in <img> whose load the test finishes by hand. */
function fakeImages() {
  const made: (HTMLImageElement & { finish(ok: boolean): void })[] = [];
  const createImage = () => {
    const image = {
      src: "",
      naturalWidth: 0,
      decoding: "auto",
      referrerPolicy: "",
      onload: null as (() => void) | null,
      onerror: null as (() => void) | null,
      finish(ok: boolean) {
        if (ok) {
          this.naturalWidth = 64;
          this.onload?.();
        } else this.onerror?.();
      },
    };
    made.push(image as unknown as HTMLImageElement & { finish(ok: boolean): void });
    return image as unknown as HTMLImageElement;
  };
  return { made, createImage };
}

describe("photo faces", () => {
  test("initials while the photo loads, the photo once it has, initials for good if it fails", () => {
    const { made, createImage } = fakeImages();
    let loads = 0;
    const cache = createPhotoCache({ createImage, onLoad: () => (loads += 1) });
    expect(cache.get("/api/assets/v2/static/a/")).toBeNull();
    expect(cache.get("/api/assets/v2/static/a/")).toBeNull();
    expect(made).toHaveLength(1);
    made[0]!.finish(true);
    expect(loads).toBe(1);
    expect(cache.get("/api/assets/v2/static/a/")).toBe(made[0]);

    expect(cache.get("/api/assets/v2/static/b/")).toBeNull();
    made[1]!.finish(false);
    expect(cache.get("/api/assets/v2/static/b/")).toBeNull();
    expect(made).toHaveLength(2);
  });

  test("no photo, no request", () => {
    const { made, createImage } = fakeImages();
    const cache = createPhotoCache({ createImage });
    expect(cache.get(null)).toBeNull();
    expect(made).toHaveLength(0);
  });

  test("keeps at most `max` photos, dropping the one unused longest", () => {
    const { made, createImage } = fakeImages();
    const cache = createPhotoCache({ createImage, max: 2 });
    cache.get("/a");
    cache.get("/b");
    cache.get("/a");
    cache.get("/c");
    cache.get("/b");
    expect(made.map((image) => image.src)).toEqual(["/a", "/b", "/c", "/b"]);
  });
});
