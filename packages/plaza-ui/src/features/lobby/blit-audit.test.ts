import { LOBBY_ROOMS } from "@plaza/contracts";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { auditCanvas, auditPeople, auditScene, fakeCanvases, stretchOf, type Stretch } from "./blit-audit.test-util";
import { drawScene } from "./lobby-draw";
import { PetLayer } from "./pets-layer";
import { resetPlay, setPlayFrame } from "./world-play";

/**
 * No cached picture is shown larger than it was painted, at any zoom, in any room: that is what makes
 * things in the room blurry. Nor copied without smoothing at another size: that makes them jagged.
 */

/** Meant to be soft: shadows, glows, steam and fire are blobs without an edge, stretched on purpose. */
const SOFT = /^(softOval|streak\d*|castAt|castBelow|glowAt|puff\d*|drawFire|sunlit|drawCloudShadows)\b/;
/** Under this many pixels nobody can tell. */
const TINY = 6;

let restore = () => {};
beforeAll(() => {
  restore = fakeCanvases();
});
afterAll(() => {
  restore();
  resetPlay();
});

test("what counts as stretched", () => {
  const twice = { a: 2, b: 0, c: 0, d: 2 };
  expect(stretchOf(twice, { width: 100, height: 100 }, [0, 0, 50, 50]).ratio).toBe(1);
  expect(stretchOf(twice, { width: 100, height: 100 }, [0, 0, 100, 100]).ratio).toBe(2);
  expect(stretchOf(twice, { width: 100, height: 100 }, [0, 0, 10, 10, 0, 0, 20, 20]).ratio).toBe(4);
});

describe("every room at every zoom", { timeout: 60_000 }, () => {
  test.each(LOBBY_ROOMS.map((room) => [room.id, room] as const))("%s", (_id, room) => {
    const people = auditPeople(room);
    const pets = new PetLayer(room, "christmas");
    const found = new Map<string, string>();
    // 100, 200, 400 and 600% where the view is at its closest on a dense screen.
    for (const scale of [4, 8, 16, 24]) {
      const canvas = auditCanvas(64, 64);
      canvas.audited = (s: Stretch) => {
        if (s.dst < TINY || SOFT.test(s.by)) return;
        if (s.ratio > 1.1 || (!s.smooth && Math.abs(s.ratio - 1) > 0.01))
          found.set(s.by, `${s.by}: ${s.src.toFixed(0)} px shown on ${s.dst.toFixed(0)} at ${scale} a unit`);
      };
      const now = Date.UTC(2026, 11, 20, 14) + scale * 700;
      const art = {
        frame: (k: number) => ({ image: auditCanvas(room.size.width * k, room.size.height * k), scale: k }),
      };
      const scene = auditScene(room, scale, now, "christmas", people, art);
      scene.pets = pets.frame({
        t: now,
        now,
        dtMs: 16,
        people,
        self: null,
        reducedMotion: false,
        taken: new Set(),
        view: { x0: 0, y0: 0, x1: room.size.width, y1: room.size.height },
      });
      setPlayFrame({
        room,
        you: null,
        self: null,
        moving: false,
        facing: "down",
        people: people.map((p) => p.pos),
        drawn: people,
        objects: undefined,
        now,
        reducedMotion: false,
        font: "sans-serif",
        scale,
      });
      drawScene(canvas.getContext("2d")!, scene);
    }
    expect([...found.values()]).toEqual([]);
  });
});
