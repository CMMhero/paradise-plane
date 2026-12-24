import { SERIES_1 } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { ART_MAX, ArtCache, FaceCache, RETRY_MS, sheenOf } from "./held-card-art";

const CARD = SERIES_1[0]!;
const OTHER = SERIES_1[1]!;

/** A loader the test finishes by hand. */
function manual() {
  const pending: { url: string; done: (image: CanvasImageSource | null) => void }[] = [];
  return {
    pending,
    load: (url: string, done: (image: CanvasImageSource | null) => void) => void pending.push({ url, done }),
  };
}
const image = {} as CanvasImageSource;

describe("ArtCache", () => {
  test("a picture on its way is null, asked for once, and there once it arrives", () => {
    const loader = manual();
    const cache = new ArtCache(4, loader.load, (file) => `/art/${file}`);
    expect(cache.get("a.webp", 0)).toBeNull();
    expect(cache.get("a.webp", 5)).toBeNull();
    expect(loader.pending.map((p) => p.url)).toEqual(["/art/a.webp"]);
    loader.pending[0]!.done(image);
    expect(cache.get("a.webp", 10)).toBe(image);
  });

  test("keeps at most `max`, dropping the least recently used", () => {
    const loader = manual();
    const cache = new ArtCache(3, loader.load, (file) => file);
    for (const file of ["a", "b", "c"]) {
      cache.get(file);
      loader.pending.at(-1)!.done(image);
    }
    cache.get("a"); // a is fresh again, b is the oldest
    cache.get("d");
    loader.pending.at(-1)!.done(image);
    expect(cache.size).toBe(3);
    expect(cache.get("a")).toBe(image);
    expect(cache.get("c")).toBe(image);
    const before = loader.pending.length;
    expect(cache.get("b")).toBeNull();
    expect(loader.pending.length).toBe(before + 1);
    expect(ART_MAX).toBeGreaterThan(8);
  });

  test("a failed picture is quiet, then tried again after a while, never thrown", () => {
    const loader = manual();
    const cache = new ArtCache(4, loader.load, (file) => file);
    expect(cache.get("x", 0)).toBeNull();
    loader.pending[0]!.done(null);
    expect(cache.get("x", Date.now())).toBeNull();
    expect(loader.pending).toHaveLength(1);
    expect(cache.get("x", Date.now() + RETRY_MS + 1)).toBeNull();
    expect(loader.pending).toHaveLength(2);
    loader.pending[1]!.done(image);
    expect(cache.get("x", Date.now() + RETRY_MS * 3)).toBe(image);
  });

  test("a url that throws is a failure, not an error", () => {
    const loader = manual();
    const cache = new ArtCache(4, loader.load, () => {
      throw new Error("no api base");
    });
    expect(cache.get("x", 0)).toBeNull();
    expect(loader.pending).toHaveLength(0);
  });
});

/** A canvas that only records that it was painted on. */
function fakeCanvas(log: string[]) {
  const ctx = new Proxy(
    {},
    {
      get: (_target, name) => {
        if (name === "createLinearGradient" || name === "createRadialGradient") return () => ({ addColorStop() {} });
        if (name === "measureText") return () => ({ width: 10 });
        return (...args: unknown[]) => void log.push(`${String(name)}:${args.length}`);
      },
      set: () => true,
    },
  );
  return { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
}

describe("FaceCache", () => {
  test("paints a face once, and again only when its picture has arrived", () => {
    const loader = manual();
    const art = new ArtCache(4, loader.load, (file) => file);
    let made = 0;
    const log: string[] = [];
    const faces = new FaceCache(art, 8, () => {
      made += 1;
      return fakeCanvas(log);
    });
    const first = faces.face(CARD, "foil", "front", 0);
    expect(first).not.toBeNull();
    expect(faces.face(CARD, "foil", "front", 1)).toBe(first);
    const painted = log.length;
    loader.pending[0]!.done({ width: 10, height: 10 } as unknown as CanvasImageSource);
    const again = faces.face(CARD, "foil", "front", 2);
    expect(again).toBe(first);
    expect(log.length).toBeGreaterThan(painted);
    const after = log.length;
    faces.face(CARD, "foil", "front", 3);
    expect(log.length).toBe(after);
    expect(made).toBe(1);
  });

  test("the back never waits for art, and finishes have their own face", () => {
    const loader = manual();
    const faces = new FaceCache(new ArtCache(4, loader.load, (f) => f), 8, () => fakeCanvas([]));
    faces.face(CARD, "standard", "back");
    expect(loader.pending).toHaveLength(0);
    expect(faces.face(CARD, "standard", "front")).not.toBe(faces.face(CARD, "holo", "front"));
  });

  test("is bounded", () => {
    const faces = new FaceCache(new ArtCache(4, manual().load), 2, () => fakeCanvas([]));
    faces.face(CARD, "standard", "front");
    faces.face(CARD, "foil", "front");
    faces.face(OTHER, "standard", "front");
    expect(faces.size).toBe(2);
  });

  test("no canvas to paint on (or one that throws) gives null instead of an error", () => {
    const none = new FaceCache(new ArtCache(4, manual().load), 2, () => null);
    expect(none.face(CARD, "standard", "front")).toBeNull();
    const broken = new FaceCache(new ArtCache(4, manual().load), 2, () => {
      throw new Error("out of memory");
    });
    expect(broken.face(CARD, "standard", "front")).toBeNull();
  });
});

describe("sheenOf", () => {
  test("a standard print does not shimmer; the others do, each its own way", () => {
    expect(sheenOf("standard", 1_000, false)).toBeNull();
    const kinds = (["foil", "holo", "special", "rainbow", "heat", "xray"] as const).map(
      (finish) => sheenOf(finish, 1_000, false)?.kind,
    );
    expect(kinds).toEqual(["sweep", "holo", "gold", "rainbow", "heat", "scan"]);
  });

  test("runs on the clock: the same moment gives the same look whatever the frame rate", () => {
    for (const finish of ["foil", "rainbow", "xray"] as const) {
      const at = (ms: number) => sheenOf(finish, ms, false, 0.3);
      expect(at(12_345)).toEqual(at(12_345));
      // 120 frames of 8 ms or 60 of 16 ms end on the same moment.
      let t = 0;
      for (let i = 0; i < 120; i++) t += 1000 / 120;
      let u = 0;
      for (let i = 0; i < 60; i++) u += 1000 / 60;
      expect(at(t)?.at).toBeCloseTo(at(u)?.at ?? -1, 6);
    }
  });

  test("a band eases in and out, never jumping, and rests between sweeps", () => {
    let last = 0;
    for (let ms = 0; ms < 3_400; ms += 20) {
      const sheen = sheenOf("foil", ms, false)!;
      expect(Math.abs(sheen.alpha - last)).toBeLessThan(0.12);
      expect(sheen.alpha).toBeGreaterThanOrEqual(0);
      last = sheen.alpha;
    }
    expect(sheenOf("foil", 3_300, false)!.alpha).toBeLessThan(0.01);
  });

  test("reduced motion holds still", () => {
    for (const finish of ["foil", "holo", "rainbow", "heat", "xray", "special"] as const) {
      expect(sheenOf(finish, 100, true)).toEqual(sheenOf(finish, 99_999, true));
    }
  });

  test("phase moves two people's shimmers apart", () => {
    expect(sheenOf("holo", 500, false, 0)?.at).not.toBe(sheenOf("holo", 500, false, 0.5)?.at);
  });
});
