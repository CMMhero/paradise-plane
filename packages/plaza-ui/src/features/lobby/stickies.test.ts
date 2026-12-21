import { isStickyPad, roomById, stickyPadObjects } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { FLUTTER_MS, OPEN_CURL, padKey, padLook, SETTLE_MS, STICKY_PAPERS, stickyMotion } from "./stickies";

test("the reception counter, three office desks, the meeting table and a library desk have pads", () => {
  const expected = { hallway: 1, office: 3, meeting: 1, library: 1 } as const;
  for (const [id, count] of Object.entries(expected) as [keyof typeof expected, number][]) {
    const pads = roomById(id).objects.filter(isStickyPad);
    expect(pads, id).toHaveLength(count);
    expect(stickyPadObjects(id)).toEqual(pads);
  }
  expect(stickyPadObjects("gym")).toEqual([]);
});

test("pads never share a desk with a gadget or the phone", () => {
  for (const id of ["office", "library", "hallway", "meeting"] as const) {
    const room = roomById(id);
    for (const pad of room.objects.filter(isStickyPad))
      for (const other of room.objects) {
        // Large things (the reception desk, wall screens) hold or sit behind pads; small ones stay clear.
        if (other === pad || other.w > 200) continue;
        const apart =
          pad.x + pad.w <= other.x ||
          other.x + other.w <= pad.x ||
          pad.y + pad.h <= other.y ||
          other.y + other.h <= pad.y;
        expect(apart, `${id}/${pad.id} over ${other.id}`).toBe(true);
      }
  }
});

test("each pad keeps one look; its loose notes are other colours", () => {
  const keys = roomById("office").objects.filter(isStickyPad).map(padKey);
  expect(new Set(keys).size).toBe(keys.length);
  for (const key of [...keys, "a@1,2", "stickies@760,228", "x@0,0"]) {
    const look = padLook(key);
    expect(padLook(key)).toEqual(look);
    expect(STICKY_PAPERS).toContain(look.paper);
    expect(look.loose).not.toContain(look.paper);
    expect(look.loose[0]).not.toBe(look.loose[1]);
    expect(look.curl).toBeGreaterThanOrEqual(0);
    expect(look.curl).toBeLessThan(OPEN_CURL);
  }
});

test("opening flutters the sheet, then it stays curled until the panel closes", () => {
  const rest = 0.3;
  expect(stickyMotion(false, 0, 10_000, rest, false)).toEqual({ curl: rest, wave: 0 });
  const waves = Array.from({ length: 20 }, (_, i) => stickyMotion(true, 0, (i * FLUTTER_MS) / 20, rest, false).wave);
  expect(Math.max(...waves)).toBeGreaterThan(0.5);
  for (let i = 0; i <= 20; i++) {
    const { curl } = stickyMotion(true, 0, (i * FLUTTER_MS) / 20, rest, false);
    expect(curl).toBeGreaterThanOrEqual(0);
    expect(curl).toBeLessThanOrEqual(1);
  }
  expect(stickyMotion(true, 0, FLUTTER_MS, rest, false)).toEqual({ curl: OPEN_CURL, wave: 0 });
  // Closing lays it back to its resting curl.
  expect(stickyMotion(false, 0, 0, rest, false).curl).toBeCloseTo(OPEN_CURL);
  expect(stickyMotion(false, 0, SETTLE_MS, rest, false).curl).toBeCloseTo(rest);
});

test("reduced motion lifts and drops the sheet without a flutter", () => {
  for (const at of [0, 100, 500, FLUTTER_MS * 2]) {
    expect(stickyMotion(true, 0, at, 0, true)).toEqual({ curl: OPEN_CURL, wave: 0 });
    expect(stickyMotion(false, 0, at, 0.2, true)).toEqual({ curl: 0.2, wave: 0 });
  }
});
